import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { exportGlb, isGlb } from './export.ts'
import {
  bytesToDataUrl,
  galleryMeshFor,
  memoryStore,
  persistableMesh,
  pruneSessionMeshes,
  readGallery,
  removeGalleryItem,
  saveGalleryItem,
} from './gallery.ts'
import { MOCK_STAGE_MS, runForge, type JobView } from './run.ts'
import { SAMPLE_MESHES, selectSample } from './samples.ts'
import { MAX_IMAGE_BYTES, validateDraft } from './validate.ts'
import { handleGenerateRequest, LIVE_MAX_POLLS, LIVE_POLL_INTERVAL_MS, readLiveConfig, type FetchLike } from '../../server/live.ts'

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function walk(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'test-results') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walk(full))
    else files.push(full)
  }
  return files
}

function flush(queue: Array<{ fn: () => void; ms: number }>) {
  const ordered = [...queue].sort((a, b) => a.ms - b.ms)
  queue.length = 0
  for (const timer of ordered) timer.fn()
}

const png = { name: 'study.png', type: 'image/png', size: 2048 }

describe('mock job lifecycle', () => {
  test('a prompt walks the stages and resolves to a bundled GLB', () => {
    const stages: JobView[] = []
    const timers: Array<{ fn: () => void; ms: number }> = []
    const prompt = 'a small clay cup'
    runForge({
      id: 'job-prompt',
      draft: { prompt, image: null },
      useLive: false,
      now: 1_700_000_000_000,
      schedule: (fn, ms) => timers.push({ fn, ms }),
      onUpdate: (view) => stages.push(view),
      requestLive: () => {
        throw new Error('live endpoint should not be called')
      },
    })
    expect(stages.map((view) => view.stage)).toEqual(['queued'])
    expect(timers.map((timer) => timer.ms)).toEqual([MOCK_STAGE_MS, MOCK_STAGE_MS * 2, MOCK_STAGE_MS * 3])
    flush(timers)
    expect(stages.map((view) => view.stage)).toEqual(['queued', 'shape', 'texture', 'ready'])
    const ready = stages.at(-1)!
    const sample = selectSample(prompt)
    expect(ready.mode).toBe('mock')
    expect(ready.meshRef).toBe(sample.src)
    expect(ready.meshLabel).toBe(sample.label)
    expect(SAMPLE_MESHES.map((mesh) => mesh.src)).toContain(ready.meshRef)
    expect(ready.notice).toBeNull()
  })

  test('an image-only fixture resolves to the default bundled GLB', () => {
    const stages: JobView[] = []
    const timers: Array<{ fn: () => void; ms: number }> = []
    runForge({
      id: 'job-image',
      draft: { prompt: '   ', image: png },
      useLive: false,
      now: 1_700_000_000_000,
      schedule: (fn, ms) => timers.push({ fn, ms }),
      onUpdate: (view) => stages.push(view),
      requestLive: () => {
        throw new Error('live endpoint should not be called')
      },
    })
    flush(timers)
    const ready = stages.at(-1)!
    expect(stages.map((view) => view.stage)).toEqual(['queued', 'shape', 'texture', 'ready'])
    expect(ready.mode).toBe('mock')
    expect(ready.prompt).toBe('')
    expect(ready.imageName).toBe('study.png')
    expect(ready.meshRef).toBe(SAMPLE_MESHES[0]!.src)
    expect(selectSample('').src).toBe(SAMPLE_MESHES[0]!.src)
  })
})

describe('prompt and image validation', () => {
  test('rejects empty, oversized, and unsupported input', () => {
    expect(validateDraft({ prompt: '', image: null }).ok).toBe(false)
    expect(validateDraft({ prompt: '   ', image: null }).ok).toBe(false)
    const oversized = validateDraft({
      prompt: '',
      image: { name: 'big.png', type: 'image/png', size: MAX_IMAGE_BYTES + 1 },
    })
    expect(oversized.ok).toBe(false)
    if (!oversized.ok) expect(oversized.error).toContain('2 MB')
    const gif = validateDraft({
      prompt: 'cup',
      image: { name: 'anim.gif', type: 'image/gif', size: 1200 },
    })
    expect(gif.ok).toBe(false)
    if (!gif.ok) expect(gif.error).toContain('PNG')
  })

  test('accepts a short prompt and a valid image-only draft', () => {
    const prompt = validateDraft({ prompt: '  cup  ', image: null })
    expect(prompt.ok).toBe(true)
    if (prompt.ok) expect(prompt.prompt).toBe('cup')
    const image = validateDraft({ prompt: '', image: { name: 'ref.webp', type: 'image/webp', size: 4096 } })
    expect(image.ok).toBe(true)
    if (image.ok) {
      expect(image.prompt).toBe('')
      expect(image.image?.type).toBe('image/webp')
    }
    const jpeg = validateDraft({ prompt: '', image: { name: 'ref.jpg', type: 'image/jpg', size: 100 } })
    expect(jpeg.ok).toBe(true)
    if (jpeg.ok) expect(jpeg.image?.type).toBe('image/jpeg')
    const untyped = validateDraft({ prompt: '', image: { name: 'study.png', type: '', size: 100 } })
    expect(untyped.ok).toBe(true)
    if (untyped.ok) expect(untyped.image?.type).toBe('image/png')
    const unlabeled = validateDraft({
      prompt: '',
      image: { name: 'study.webp', type: 'application/octet-stream', size: 100 },
    })
    expect(unlabeled.ok).toBe(true)
    if (unlabeled.ok) expect(unlabeled.image?.type).toBe('image/webp')
    const textFile = validateDraft({ prompt: '', image: { name: 'notes.txt', type: '', size: 20 } })
    expect(textFile.ok).toBe(false)
  })
})

describe('gallery persistence', () => {
  test('saves and restores a finished job from a storage stub', () => {
    const store = memoryStore()
    const sample = selectSample('a small clay cup')
    const saved = saveGalleryItem(store, {
      id: 'job-1',
      prompt: 'a small clay cup',
      imageName: null,
      mode: 'mock',
      createdAt: '2026-11-28T00:00:00.000Z',
      meshRef: sample.src,
      meshLabel: sample.label,
      note: null,
    })
    expect(saved).toHaveLength(1)
    const loaded = readGallery(store)
    expect(loaded[0]?.prompt).toBe('a small clay cup')
    expect(loaded[0]?.mode).toBe('mock')
    expect(loaded[0]?.meshRef).toBe(sample.src)
    expect(loaded[0]?.createdAt).toBe('2026-11-28T00:00:00.000Z')
    expect(removeGalleryItem(store, 'job-1')).toEqual([])
    expect(readGallery(store)).toEqual([])
  })

  test('keeps a reloadable fixture when a live mesh is too large', () => {
    const stored = persistableMesh({
      mode: 'live',
      bundledRef: SAMPLE_MESHES[1]!.src,
      liveBytes: new Uint8Array(32),
      limit: 8,
    })
    expect(stored.meshRef).toBe(SAMPLE_MESHES[1]!.src)
    expect(stored.note).toContain('mock fixture')
  })

  test('keeps the live mesh for the current session when storage falls back', () => {
    const liveRef = bytesToDataUrl(new Uint8Array([0x67, 0x6c, 0x54, 0x46, 1, 2, 3, 4]))
    const stored = galleryMeshFor(
      { mode: 'live', prompt: 'a small clay cup', meshRef: liveRef, notice: null },
      4,
    )
    expect(liveRef.startsWith('data:')).toBe(true)
    expect(stored.meshRef).toBe(selectSample('a small clay cup').src)
    expect(stored.meshRef).not.toBe(liveRef)
    expect(stored.note).toContain('mock fixture')
    expect(stored.mode).toBe('mock')
    const kept = galleryMeshFor({ mode: 'live', prompt: 'a small clay cup', meshRef: liveRef, notice: null })
    expect(kept.mode).toBe('live')
    expect(kept.meshRef.startsWith('data:')).toBe(true)
  })

  test('drops session meshes that are no longer in the gallery', () => {
    const session = new Map<string, string>([
      ['kept', 'data:model/gltf-binary;base64,aaa'],
      ['removed', 'data:model/gltf-binary;base64,bbb'],
    ])
    pruneSessionMeshes(session, [{ id: 'kept' }])
    expect([...session.keys()]).toEqual(['kept'])
  })
})

describe('GLB export', () => {
  test('yields a .glb payload for a mock result', async () => {
    const sample = SAMPLE_MESHES[0]!
    const file = path.join(appRoot, 'public', sample.src)
    const result = await exportGlb({
      label: sample.label,
      meshRef: sample.src,
      read: async (meshRef) => readFileSync(path.join(appRoot, 'public', meshRef)),
    })
    expect(result.filename).toBe('faceted-prism.glb')
    expect(isGlb(result.bytes)).toBe(true)
    expect(result.bytes.byteLength).toBe(statSync(file).size)
    expect(result.bytes.byteLength).toBeLessThan(80_000)
  })

  test('bundled fixtures are original, tiny, and textured', () => {
    const note = readFileSync(path.join(appRoot, 'public/samples/SOURCE.txt'), 'utf8')
    expect(note.toLowerCase()).toContain('original')
    expect(note.toLowerCase()).toContain('procedural')
    expect(note.toLowerCase()).toContain('not model outputs')
    const files = readdirSync(path.join(appRoot, 'public/samples')).filter((name) => name.endsWith('.glb'))
    expect(files.sort()).toEqual(SAMPLE_MESHES.map((mesh) => path.basename(mesh.src)).sort())
    for (const mesh of SAMPLE_MESHES) {
      const bytes = readFileSync(path.join(appRoot, 'public', mesh.src))
      expect(bytes.byteLength).toBeLessThan(80_000)
      expect(isGlb(bytes)).toBe(true)
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      const jsonLength = view.getUint32(12, true)
      const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))) as {
        materials: Array<{ pbrMetallicRoughness: { baseColorTexture: { index: number } } }>
        asset: { generator: string }
      }
      expect(json.asset.generator).toContain('generate-samples.ts')
      expect(json.materials[0]?.pbrMetallicRoughness.baseColorTexture.index).toBe(0)
      const text = bytes.toString('latin1')
      expect(text).not.toMatch(/sketchfab|mixamo|tencent/i)
    }
  })
})

describe('adapter off by default and no keys in the client', () => {
  test('unset env does not call the network', async () => {
    expect(LIVE_MAX_POLLS * LIVE_POLL_INTERVAL_MS).toBeGreaterThanOrEqual(150_000)
    expect(readLiveConfig({}).enabled).toBe(false)
    expect(readLiveConfig({ HUNYUAN3D_API_BASE: '   ' }).enabled).toBe(false)
    let calls = 0
    const fetchImpl: FetchLike = async () => {
      calls += 1
      throw new Error('network should not be called')
    }
    const quiet = await handleGenerateRequest(
      { text: 'cup', useLive: false },
      {},
      fetchImpl,
    )
    const unset = await handleGenerateRequest(
      { text: 'cup', useLive: true },
      {},
      fetchImpl,
    )
    expect(calls).toBe(0)
    expect(quiet.json).toEqual({ mode: 'mock', notice: null })
    expect(unset.json).toEqual({ mode: 'mock', notice: 'Live adapter is off. Showing a mock fixture.' })

    let clientCalls = 0
    const stages: string[] = []
    const timers: Array<{ fn: () => void; ms: number }> = []
    runForge({
      id: 'job-default',
      draft: { prompt: 'cup', image: null },
      useLive: false,
      now: 10,
      schedule: (fn, ms) => timers.push({ fn, ms }),
      onUpdate: (view) => stages.push(view.stage),
      requestLive: async () => {
        clientCalls += 1
        return { mode: 'error', error: 'nope', notice: 'nope' }
      },
    })
    flush(timers)
    expect(clientCalls).toBe(0)
    expect(stages.at(-1)).toBe('ready')
  })

  test('a live failure falls back to a mock fixture', async () => {
    const sample = readFileSync(path.join(appRoot, 'public/samples/prism.glb'))
    let calls = 0
    const seen: string[] = []
    const fetchImpl: FetchLike = async (url, init) => {
      calls += 1
      seen.push(`${init?.method ?? 'GET'} ${url} ${init?.headers?.authorization ?? ''}`)
      if (url.endsWith('/generate')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ uid: 'uid-1' }),
          arrayBuffer: async () => new ArrayBuffer(0),
        }
      }
      if (calls === 2) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ status: 'processing' }),
          arrayBuffer: async () => new ArrayBuffer(0),
        }
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ status: 'completed', model_base64: sample.toString('base64') }),
        arrayBuffer: async () => new ArrayBuffer(0),
      }
    }
    const live = await handleGenerateRequest(
      { text: 'cup', useLive: true },
      { HUNYUAN3D_API_BASE: 'http://127.0.0.1:8081', HUNYUAN3D_API_TOKEN: 'test-token-value' },
      fetchImpl,
      { wait: async () => undefined },
    )
    expect(calls).toBe(3)
    expect(seen[0]).toContain('POST http://127.0.0.1:8081/generate')
    expect(seen[0]).toContain('Bearer test-token-value')
    expect(seen[2]).toContain('/status/uid-1')
    expect(live.status).toBe(200)
    if (live.json.mode !== 'live') throw new Error('expected a live glb')
    expect(isGlb(Buffer.from(live.json.glbBase64, 'base64'))).toBe(true)
    expect(JSON.stringify(live.json)).not.toContain('test-token-value')

    const failed = await handleGenerateRequest(
      { text: 'cup', useLive: true },
      { HUNYUAN3D_API_BASE: 'http://127.0.0.1:9' },
      async () => {
        throw new Error('connect ECONNREFUSED')
      },
    )
    expect(failed.json.mode).toBe('error')
    if (failed.json.mode === 'error') expect(failed.json.notice).toContain('mock fixture')
  })

  test('client source and the production bundle contain no API keys', () => {
    const clientFiles = walk(path.join(appRoot, 'src')).filter(
      (file) => /\.(ts|tsx|css|html)$/.test(file) && !file.endsWith('.test.ts'),
    )
    expect(clientFiles.length).toBeGreaterThan(0)
    for (const file of clientFiles) {
      const text = readFileSync(file, 'utf8')
      expect(text).not.toContain('HUNYUAN3D_API')
      expect(text).not.toContain('import.meta.env')
      expect(text).not.toContain('process.env')
      expect(text).not.toContain('server/live')
      expect(text).not.toContain('server/plugin')
      expect(text).not.toMatch(/VITE_[A-Z0-9_]*KEY/)
      expect(text).not.toMatch(/sk-[A-Za-z0-9]{8,}/)
    }
    const example = readFileSync(path.join(appRoot, '.env.example'), 'utf8')
    expect(example).toContain('HUNYUAN3D_API_BASE=')
    expect(example).toContain('HUNYUAN3D_API_TOKEN=')
    expect(example).not.toMatch(/VITE_/)
    for (const line of example.split('\n')) {
      if (!line || line.trim().startsWith('#')) continue
      const value = line.slice(line.indexOf('=') + 1).trim()
      expect(value).toBe('')
    }

    const build = spawnSync('bun', ['run', 'build'], {
      cwd: appRoot,
      encoding: 'utf8',
      timeout: 120_000,
    })
    expect(build.status, build.stdout + build.stderr).toBe(0)
    const assets = walk(path.join(appRoot, 'dist')).filter((file) => /\.(js|css|html)$/.test(file))
    expect(assets.length).toBeGreaterThan(0)
    for (const file of assets) {
      const text = readFileSync(file, 'utf8')
      expect(text).not.toContain('HUNYUAN3D_API')
      expect(text).not.toContain('test-token-value')
      expect(text).not.toMatch(/VITE_[A-Z0-9_]*KEY/)
      expect(text).not.toMatch(/sk-[A-Za-z0-9]{8,}/)
      expect(text).not.toMatch(/Bearer\s+[A-Za-z0-9_\-.]{8,}/)
    }
  })
})
