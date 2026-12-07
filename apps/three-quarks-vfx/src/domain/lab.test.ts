import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { captureClip, captureScreenshot, extensionForClip, type ClipRecorder } from './capture.ts'
import {
  buildParticleSystemConfig,
  defaultControls,
  isDocumentedConfig,
  PRESET_ORDER,
  presetCatalog,
  type LabControls,
} from './lab.ts'

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function walk(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'test-results' || entry.name === 'playwright-report') {
      continue
    }
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walk(full))
    else files.push(full)
  }
  return files
}

describe('preset catalog', () => {
  test('exposes sparks, trails, embers, and magic burst with documented configs', () => {
    const catalog = presetCatalog()
    expect(catalog.map((preset) => preset.name)).toEqual(['sparks', 'trails', 'embers', 'magic burst'])
    expect(catalog.map((preset) => preset.id)).toEqual([...PRESET_ORDER])
    for (const preset of catalog) {
      expect(isDocumentedConfig(preset.config)).toBe(true)
      expect(preset.config.shape.type).toMatch(/point|cone|sphere/)
      expect(preset.config.renderMode).toMatch(/BillBoard|StretchedBillBoard|Mesh|Trail/)
      expect(preset.config.emissionOverTime).toBeGreaterThanOrEqual(0)
      expect(typeof preset.config.startColor.r).toBe('number')
      expect(typeof preset.config.startColor.g).toBe('number')
      expect(typeof preset.config.startColor.b).toBe('number')
      expect(typeof preset.config.startColor.a).toBe('number')
      expect(preset.config.startSize).toBeGreaterThan(0)
      expect(preset.config.startLife).toBeTruthy()
    }
    const byName = Object.fromEntries(catalog.map((preset) => [preset.name, preset.config]))
    expect(byName.sparks?.shape.type).toBe('cone')
    expect(byName.sparks?.renderMode).toBe('BillBoard')
    expect(byName.trails?.renderMode).toBe('Trail')
    expect(byName.trails?.trail?.startLength).toBeGreaterThan(0)
    expect(byName.embers?.shape.type).toBe('cone')
    expect(byName['magic burst']?.shape.type).toBe('sphere')
    const burst = byName['magic burst']?.emissionBursts?.[0]
    expect(burst?.time).toBe(0)
    expect(burst?.count).toBeGreaterThan(0)
    expect(burst?.cycle).toBe(1)
    expect(burst?.interval).toBeGreaterThanOrEqual(0)
    expect(burst?.probability).toBe(1)
    expect(JSON.stringify(catalog)).not.toMatch(/shuriken|unity|quarks\.art\/create/i)
  })
})

describe('parameter application', () => {
  test('emission, color, size, and lifetime update the particle system config', () => {
    const base = defaultControls('sparks')
    const changed: LabControls = {
      emission: base.emission + 17,
      hue: base.hue + 80,
      size: base.size + 0.2,
      lifetime: base.lifetime + 0.8,
      burstCount: base.burstCount,
    }
    const before = buildParticleSystemConfig('sparks', base)
    const after = buildParticleSystemConfig('sparks', changed)
    expect(after.emissionOverTime).toBe(changed.emission)
    expect(after.emissionOverTime).not.toBe(before.emissionOverTime)
    expect(after.startSize).toBe(changed.size)
    expect(after.startSize).not.toBe(before.startSize)
    expect(Array.isArray(after.startLife)).toBe(true)
    if (Array.isArray(after.startLife)) expect(after.startLife[1]).toBe(changed.lifetime)
    expect(after.startLife).not.toEqual(before.startLife)
    expect(after.startColor).not.toEqual(before.startColor)
    expect(after.startColor.r).toBeGreaterThanOrEqual(0)
    expect(after.startColor.a).toBe(1)
    expect(isDocumentedConfig(after)).toBe(true)
  })

  test('magic burst count and emission rate are separate documented fields', () => {
    const base = defaultControls('magic-burst')
    const changed = buildParticleSystemConfig('magic-burst', {
      ...base,
      emission: 6,
      burstCount: base.burstCount + 11,
    })
    expect(changed.emissionOverTime).toBe(6)
    expect(changed.emissionBursts?.[0]?.count).toBe(base.burstCount + 11)
    expect(changed.emissionBursts?.[0]?.time).toBe(0)
    expect(changed.duration).toBeLessThan(3)
    expect(changed.looping).toBe(true)
  })
})

describe('capture helpers', () => {
  test('screenshot helper returns a PNG blob or data URL from a stub canvas', async () => {
    const blob = await captureScreenshot({
      toBlob: (callback, type) => callback(new Blob(['png'], { type })),
    })
    expect(blob).toBeInstanceOf(Blob)
    expect((blob as Blob).type).toBe('image/png')

    const url = await captureScreenshot({
      toDataURL: (type) => `data:${type};base64,aGk=`,
    })
    expect(url).toBe('data:image/png;base64,aGk=')
  })

  test('clip helper starts from a stub recorder and skips when MediaRecorder is absent', async () => {
    let started = false
    class StubRecorder implements ClipRecorder {
      ondataavailable: ((event: { data: Blob }) => void) | null = null
      onstop: (() => void) | null = null
      onerror: ((event: unknown) => void) | null = null
      constructor(_stream: unknown) {}
      start() {
        started = true
        this.ondataavailable?.({ data: new Blob(['frame'], { type: 'video/webm' }) })
      }
      stop() {
        this.onstop?.()
      }
    }

    const recorded = await captureClip({
      stream: { stub: true },
      durationMs: 10,
      recorder: StubRecorder,
    })
    expect(started).toBe(true)
    expect(recorded.status).toBe('recorded')
    if (recorded.status === 'recorded') expect(recorded.blob.size).toBeGreaterThan(0)

    const skipped = await captureClip({ stream: { stub: true }, recorder: null })
    expect(skipped).toEqual({ status: 'skipped', reason: 'MediaRecorder is unavailable' })
  })

  test('clip filenames follow the recorded mime type', () => {
    expect(extensionForClip('video/webm;codecs=vp8')).toBe('webm')
    expect(extensionForClip('video/webm')).toBe('webm')
    expect(extensionForClip('video/mp4')).toBe('mp4')
    expect(extensionForClip(undefined)).toBe('webm')
  })
})

describe('no secrets', () => {
  test('the client has no VITE keys and no paid API clients', () => {
    const pkg = JSON.parse(readFileSync(path.join(appRoot, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    const names = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]
    expect(names).toContain('three')
    expect(names).toContain('three.quarks')
    expect(names).toContain('quarks.r3f')
    for (const name of names) {
      expect(name).not.toMatch(/openai|anthropic|stripe|generative-ai|groq/i)
    }
    const threeVersion = JSON.parse(readFileSync(path.join(appRoot, 'node_modules/three/package.json'), 'utf8')).version as string
    const [major, minor] = threeVersion.split('.').map(Number)
    expect(major > 0 || (major === 0 && minor >= 182)).toBe(true)

    const sources = walk(appRoot).filter((file) => /\.(ts|tsx|css|html|json|toml)$/.test(file) && !file.endsWith('.test.ts'))
    expect(sources.length).toBeGreaterThan(0)
    for (const file of sources) {
      const text = readFileSync(file, 'utf8')
      expect(text).not.toMatch(/VITE_[A-Z0-9_]+/)
      expect(text).not.toMatch(/sk-[A-Za-z0-9]{8,}/)
      expect(text).not.toMatch(/api\.openai\.com|api\.anthropic\.com|api\.stripe\.com/)
      expect(text).not.toContain('QuarksLoader')
      expect(text).not.toContain('QuarksEffect')
      expect(text).not.toContain('three.quarks/webgpu')
      expect(text).not.toContain('quarks.nodes')
    }

    const build = spawnSync('bun', ['run', 'build'], { cwd: appRoot, encoding: 'utf8', timeout: 120_000 })
    expect(build.status, build.stdout + build.stderr).toBe(0)
    const assets = walk(path.join(appRoot, 'dist')).filter((file) => /\.(js|css|html)$/.test(file))
    expect(assets.length).toBeGreaterThan(0)
    for (const file of assets) {
      const text = readFileSync(file, 'utf8')
      expect(text).not.toMatch(/VITE_[A-Z0-9_]*KEY/)
      expect(text).not.toMatch(/sk-[A-Za-z0-9]{8,}/)
      expect(text).not.toMatch(/api\.openai\.com|api\.anthropic\.com|api\.stripe\.com/)
    }
  })
})
