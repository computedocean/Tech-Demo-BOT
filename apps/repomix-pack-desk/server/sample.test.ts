import { describe, expect, test } from 'bun:test'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { packSample } from './pack.ts'
import { PRECOMPUTED_DIR, SAMPLE_DIR } from './paths.ts'
import { buildCliOptions } from './options.ts'

const SAMPLE_FILES = [
  'README.md',
  'package.json',
  'src/App.tsx',
  'src/main.tsx',
  'src/components/Lane.tsx',
  'src/components/PebbleCard.tsx',
  'src/lib/counts.ts',
  'src/lib/labels.ts',
  'src/styles.css',
]

describe('bundled sample and precomputed pack', () => {
  test('the synthetic sample and the committed XML pack parse', async () => {
    const listed = await walk(SAMPLE_DIR)
    expect(listed.sort()).toEqual([...SAMPLE_FILES].sort())
    const readme = await readFile(path.join(SAMPLE_DIR, 'README.md'), 'utf8')
    expect(readme).toContain('Original synthetic sample')
    expect(readme.toLowerCase()).not.toContain('api_key')

    const metrics = JSON.parse(await readFile(path.join(PRECOMPUTED_DIR, 'metrics.json'), 'utf8')) as {
      style: string
      compress: boolean
      encoding: string
      filename: string
      totalFiles: number
      totalCharacters: number
      totalTokens: number
      fileTokenCounts: Record<string, number>
      fileCharCounts: Record<string, number>
    }
    expect(metrics.style).toBe('xml')
    expect(metrics.compress).toBe(false)
    expect(metrics.encoding).toBe('o200k_base')
    expect(metrics.filename).toBe('repomix-output.xml')
    expect(metrics.totalFiles).toBe(SAMPLE_FILES.length)
    expect(metrics.totalTokens).toBeGreaterThan(0)
    expect(Object.keys(metrics.fileTokenCounts).sort()).toEqual([...SAMPLE_FILES].sort())
    expect(Object.keys(metrics.fileCharCounts).sort()).toEqual([...SAMPLE_FILES].sort())

    const xml = await readFile(path.join(PRECOMPUTED_DIR, 'repomix-output.xml'), 'utf8')
    expect(xml.length).toBeGreaterThan(0)
    expect(xml).toContain('<file_summary>')
    expect(xml).toContain('Pebble Board')
    expect(xml).toContain('src/App.tsx')
    expect(metrics.totalCharacters).toBe(xml.length)
  })

  test('runCli packs the sample directory into a non-empty file with token counts', async () => {
    const metrics = JSON.parse(await readFile(path.join(PRECOMPUTED_DIR, 'metrics.json'), 'utf8')) as {
      totalTokens: number
      totalFiles: number
      fileTokenCounts: Record<string, number>
    }
    const live = await packSample({ style: 'xml', compress: false, include: '', ignore: '' })
    expect(live.output.trim().length).toBeGreaterThan(0)
    expect(live.filename).toBe('repomix-output.xml')
    expect(live.totalFiles).toBe(metrics.totalFiles)
    expect(live.totalTokens).toBe(metrics.totalTokens)
    expect(live.fileTokenCounts).toEqual(metrics.fileTokenCounts)
    expect(live.output).toContain('Pebble Board')
    const options = buildCliOptions({ style: 'xml', compress: false, include: '', ignore: '' }, '/tmp/repomix-output.xml', true)
    expect(options.remote).toBeUndefined()
    expect(Object.hasOwn(options, 'remote')).toBe(false)
    expect(options.quiet).toBe(true)
    expect(options.tokenCountEncoding).toBe('o200k_base')
  })
})

async function walk(dir: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) files.push(...(await walk(path.join(dir, entry.name), rel)))
    else files.push(rel)
  }
  return files
}
