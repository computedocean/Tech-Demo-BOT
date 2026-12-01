import { describe, expect, test } from 'bun:test'
import { buildFileTree } from './tree.ts'

describe('file tree', () => {
  test('nests paths and keeps per-file token counts', () => {
    const tree = buildFileTree({
      'src/App.tsx': 10,
      'src/lib/counts.ts': 4,
      'README.md': 2,
    })
    expect(tree.map((node) => node.name)).toEqual(['src', 'README.md'])
    const src = tree[0]
    expect(src?.kind).toBe('dir')
    expect(src?.children.map((node) => node.name)).toEqual(['lib', 'App.tsx'])
    const app = src?.children.find((node) => node.name === 'App.tsx')
    expect(app?.tokens).toBe(10)
  })
})