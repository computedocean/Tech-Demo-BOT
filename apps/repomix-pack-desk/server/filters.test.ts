import { describe, expect, test } from 'bun:test'
import { packSample } from './pack.ts'

const base = { style: 'xml' as const, include: '', ignore: '' }

describe('include, ignore, and compress', () => {
  test('include and ignore globs change fileTokenCounts', async () => {
    const included = await packSample({ ...base, compress: false, include: 'src/lib/**/*.ts' })
    expect(Object.keys(included.fileTokenCounts).sort()).toEqual(['src/lib/counts.ts', 'src/lib/labels.ts'])

    const ignored = await packSample({ ...base, compress: false, ignore: '**/*.css' })
    expect(ignored.fileTokenCounts['src/styles.css']).toBeUndefined()
    expect(ignored.fileTokenCounts['src/App.tsx']).toBeGreaterThan(0)
    expect(ignored.totalFiles).toBe(8)
  })

  test('compress changes the packed output and totalTokens, with savings from both totals', async () => {
    const plain = await packSample({ ...base, compress: false })
    const compressed = await packSample({ ...base, compress: true })
    expect(compressed.compressError).toBeNull()
    expect(compressed.compressApplied).toBe(true)
    expect(compressed.output).not.toBe(plain.output)
    expect(compressed.totalTokens).not.toBe(plain.totalTokens)
    expect(compressed.savings).not.toBeNull()
    expect(compressed.savings?.uncompressedTokens).toBe(plain.totalTokens)
    expect(compressed.savings?.compressedTokens).toBe(compressed.totalTokens)
    expect(compressed.savings?.savedTokens).toBe(plain.totalTokens - compressed.totalTokens)
    expect(compressed.savings!.savedTokens).not.toBe(0)
  })
})
