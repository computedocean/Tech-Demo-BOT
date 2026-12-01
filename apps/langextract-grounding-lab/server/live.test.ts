import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { handleExtractRequest, liveAdapterStatus, runChildJson } from './live.ts'

const root = join(import.meta.dir, '..')
const secret = 'test-secret-value'

function walk(directory: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry)
    if (entry === 'node_modules' || entry === 'dist' || entry === 'test-results') continue
    const info = statSync(path)
    if (info.isDirectory()) files.push(...walk(path))
    else files.push(path)
  }
  return files
}

describe('live adapter stays off without server keys', () => {
  test('empty and missing keys disable the adapter and do not call the runner', async () => {
    expect(liveAdapterStatus({}).enabled).toBe(false)
    expect(liveAdapterStatus({ GEMINI_API_KEY: '', LANGEXTRACT_API_KEY: '   ' }).enabled).toBe(false)
    expect(liveAdapterStatus({ LANGEXTRACT_API_KEY: 'present' }).enabled).toBe(true)

    let calls = 0
    const result = await handleExtractRequest({ text: 'Ada', prompt_description: 'Extract.', examples: [] }, {}, async () => {
      calls += 1
      return { ok: false, error: 'should not run' }
    })
    expect(calls).toBe(0)
    expect(result.json.ok).toBe(false)
    expect(result.json.code).toBe('offline')
  })

  test('a configured key is not copied into the response', async () => {
    const result = await handleExtractRequest(
      { text: 'Ada', prompt_description: 'Extract.', examples: [] },
      { GEMINI_API_KEY: secret },
      async () => ({
        ok: true,
        document: { document_id: 'live-1', text: 'Ada', extractions: [] },
      }),
    )
    expect(result.json.ok).toBe(true)
    expect(JSON.stringify(result.json).includes(secret)).toBe(false)
  })
})

describe('sidecar stdin', () => {
  test('a child that exits before reading stdin does not raise EPIPE', async () => {
    const crashes: unknown[] = []
    const onUncaught = (error: unknown) => {
      crashes.push(error)
    }
    process.on('uncaughtException', onUncaught)
    try {
      const result = await runChildJson(process.execPath, ['-e', 'process.exit(1)'], { text: 'Ada' })
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(result.ok).toBe(false)
      expect(crashes).toEqual([])
    } finally {
      process.off('uncaughtException', onUncaught)
    }
  })
})

describe('client sources and bundle', () => {
  test('src has no server key names and no VITE_ variables', () => {
    const files = walk(join(root, 'src')).filter((file) => !file.endsWith('.test.ts'))
    const blob = files.map((file) => readFileSync(file, 'utf8')).join('\n')
    expect(blob.includes('VITE_')).toBe(false)
    expect(blob.includes('GEMINI_API_KEY')).toBe(false)
    expect(blob.includes('LANGEXTRACT_API_KEY')).toBe(false)
    expect(blob.includes('api_key')).toBe(false)
    expect(readFileSync(join(root, 'index.html'), 'utf8').includes('VITE_')).toBe(false)
  })

  test('env example keeps empty server names only', () => {
    const env = readFileSync(join(root, '.env.example'), 'utf8')
    expect(env).toBe('GEMINI_API_KEY=\nLANGEXTRACT_API_KEY=\n')
    expect(env.includes('VITE_')).toBe(false)
  })

  test('the built client bundle has no server key names', () => {
    const build = spawnSync('bun', ['run', 'build'], { cwd: root, encoding: 'utf8' })
    expect(build.status, build.stdout + build.stderr).toBe(0)
    const assets = walk(join(root, 'dist'))
    const blob = assets.map((file) => readFileSync(file, 'utf8')).join('\n')
    expect(blob.includes('VITE_')).toBe(false)
    expect(blob.includes('GEMINI_API_KEY')).toBe(false)
    expect(blob.includes('LANGEXTRACT_API_KEY')).toBe(false)
    expect(blob.includes(secret)).toBe(false)
  })
})
