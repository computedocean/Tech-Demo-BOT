import { describe, expect, test } from 'bun:test'
import { lstat, mkdtemp, readdir, rm, symlink } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { packDropped, withStagedDrop } from './pack.ts'
import { MAX_FILE_BYTES, MAX_FILES } from './paths.ts'
import { assertInsideRoot, stageDroppedFiles, validateRelativePath, DropRejected } from './sanitize.ts'

const controls = { style: 'plain' as const, compress: false, include: '', ignore: '' }

describe('dropped-file sanitization and temp cleanup', () => {
  test('rejects .., absolute paths, and NUL bytes', () => {
    expect(() => validateRelativePath('../secret.txt')).toThrow(DropRejected)
    expect(() => validateRelativePath('notes/../../etc/passwd')).toThrow(/[.][.]/)
    expect(() => validateRelativePath('/etc/passwd')).toThrow(/Absolute/)
    expect(() => validateRelativePath('\\Windows\\system.ini')).toThrow(/Absolute/)
    expect(() => validateRelativePath('C:/Windows/note.txt')).toThrow(/Absolute/)
    expect(() => validateRelativePath('notes/\0hidden.txt')).toThrow(/NUL/)
    expect(validateRelativePath('src/./notes/pebble.txt')).toBe('src/notes/pebble.txt')
  })

  test('rejects oversized inputs and removes a temp dir after a failed attempt', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'repomix-pack-desk-parent-'))
    try {
      await expect(
        packDropped([{ path: '../escape.txt', content: 'nope' }], controls, parent),
      ).rejects.toThrow(/[.][.]/)
      await expect(
        packDropped([{ path: 'big.txt', content: 'x'.repeat(MAX_FILE_BYTES + 1) }], controls, parent),
      ).rejects.toThrow(/cap/)
      const tooMany = Array.from({ length: MAX_FILES + 1 }, (_, index) => ({
        path: `note-${index}.txt`,
        content: 'pebble',
      }))
      await expect(packDropped(tooMany, controls, parent)).rejects.toThrow(/Too many files/)
      expect(await readdir(parent)).toEqual([])

      await expect(
        withStagedDrop([{ path: 'note.txt', content: 'a pebble' }], async () => {
          throw new Error('pack failed')
        }, parent),
      ).rejects.toThrow('pack failed')
      expect(await readdir(parent)).toEqual([])
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })

  test('rejects a symlink inside the staged root and packs a valid drop only inside that root', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'repomix-pack-desk-parent-'))
    try {
      const staged = await stageDroppedFiles([{ path: 'lane/note.txt', content: 'hold the glass note' }], parent)
      const outside = await mkdtemp(path.join(os.tmpdir(), 'repomix-pack-desk-outside-'))
      try {
        await symlink(outside, path.join(staged.root, 'escape'))
        await expect(assertInsideRoot(staged.root, 'escape/owned.txt')).rejects.toThrow(/Symlink/)
      } finally {
        await staged.cleanup()
        await rm(outside, { recursive: true, force: true })
      }

      const packed = await packDropped(
        [
          { path: 'src/note.ts', content: 'export const pebble = "glass"\n' },
          { path: 'README.md', content: '# Dropped pebble\n' },
        ],
        controls,
        parent,
      )
      expect(packed.output).toContain('glass')
      expect(packed.totalTokens).toBeGreaterThan(0)
      expect(Object.keys(packed.fileTokenCounts).sort()).toEqual(['README.md', 'src/note.ts'])
      expect(await readdir(parent)).toEqual([])
      await expect(
        packDropped(
          [
            { path: 'foo', content: 'a file' },
            { path: 'foo/bar.txt', content: 'nested' },
          ],
          controls,
          parent,
        ),
      ).rejects.toThrow(DropRejected)
      await expect(
        packDropped(
          [
            { path: 'bar/baz.txt', content: 'nested' },
            { path: 'bar', content: 'a file' },
          ],
          controls,
          parent,
        ),
      ).rejects.toThrow(/both a file and a folder/)
      expect(await readdir(parent)).toEqual([])
      await expect(lstat(parent)).resolves.toBeTruthy()
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })
})
