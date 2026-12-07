import { describe, expect, test } from 'bun:test'
import { mergeStaged, stagedSignature } from './staged.ts'

describe('staged drops', () => {
  test('a repeated path replaces the earlier file', () => {
    const merged = mergeStaged(
      [{ path: 'note.txt', content: 'first' }],
      [{ path: 'src/./note.txt', content: 'second' }, { path: 'src/note.txt', content: 'third' }],
    )
    expect(merged).toEqual([
      { path: 'note.txt', content: 'first' },
      { path: 'src/note.txt', content: 'third' },
    ])
  })

  test('adding or removing a file changes the signature of the last pack', () => {
    const packed = [{ path: 'note.txt', content: 'glass' }]
    const added = mergeStaged(packed, [{ path: 'extra.txt', content: 'harbor' }])
    expect(stagedSignature(added)).not.toBe(stagedSignature(packed))
    expect(stagedSignature(packed.filter((file) => file.path !== 'note.txt'))).not.toBe(stagedSignature(packed))
  })
})