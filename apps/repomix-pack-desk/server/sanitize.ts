import { lstat, mkdir, mkdtemp, open, realpath, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { MAX_FILE_BYTES, MAX_FILES, MAX_TOTAL_BYTES } from './paths.ts'
import type { DroppedFile } from './types.ts'

export class DropRejected extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DropRejected'
  }
}

export function validateRelativePath(input: string): string {
  if (typeof input !== 'string' || input.length === 0 || input.trim().length === 0) {
    throw new DropRejected('A dropped file is missing its relative path.')
  }
  if (input.includes('\0')) {
    throw new DropRejected('Dropped paths cannot contain NUL bytes.')
  }
  if (input.startsWith('/') || input.startsWith('\\') || /^[A-Za-z]:[\\/]/.test(input)) {
    throw new DropRejected('Absolute paths are not accepted.')
  }
  const slash = input.replaceAll('\\', '/')
  const rawParts = slash.split('/')
  if (rawParts.some((part) => part === '..')) {
    throw new DropRejected('Dropped paths cannot contain .. segments.')
  }
  const parts = rawParts.filter((part) => part !== '' && part !== '.')
  if (parts.length === 0 || parts.some((part) => part === '..')) {
    throw new DropRejected('Dropped path is empty.')
  }
  return parts.join('/')
}

export async function assertInsideRoot(rootReal: string, relativePosix: string): Promise<string> {
  const absolute = path.resolve(rootReal, ...relativePosix.split('/'))
  const prefix = rootReal.endsWith(path.sep) ? rootReal : `${rootReal}${path.sep}`
  if (absolute !== rootReal && !absolute.startsWith(prefix)) {
    throw new DropRejected('Dropped path escapes the temp directory.')
  }

  let cursor = rootReal
  for (const part of relativePosix.split('/')) {
    cursor = path.join(cursor, part)
    try {
      const stat = await lstat(cursor)
      if (stat.isSymbolicLink()) {
        throw new DropRejected('Symlinks are not accepted.')
      }
    } catch (error) {
      if (error instanceof DropRejected) throw error
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'ENOENT') return absolute
      throw error
    }
  }
  return absolute
}

export async function removeTempDir(root: string | undefined): Promise<void> {
  if (!root) return
  await rm(root, { recursive: true, force: true })
}

export async function stageDroppedFiles(
  files: DroppedFile[],
  parent: string = os.tmpdir(),
): Promise<{ root: string; cleanup: () => Promise<void> }> {
  if (!Array.isArray(files) || files.length === 0) {
    throw new DropRejected('Drop at least one file before packing.')
  }
  if (files.length > MAX_FILES) {
    throw new DropRejected(`Too many files. This desk accepts ${MAX_FILES} files at a time.`)
  }

  let total = 0
  const normalized: { rel: string; content: string }[] = []
  const seen = new Set<string>()
  for (const file of files) {
    if (!file || typeof file.content !== 'string') {
      throw new DropRejected('Each dropped file needs text content.')
    }
    const rel = validateRelativePath(file.path)
    if (seen.has(rel)) throw new DropRejected(`Duplicate path "${rel}".`)
    seen.add(rel)
    const bytes = Buffer.byteLength(file.content, 'utf8')
    if (bytes > MAX_FILE_BYTES) {
      throw new DropRejected(`"${rel}" exceeds the ${MAX_FILE_BYTES} byte file cap.`)
    }
    total += bytes
    if (total > MAX_TOTAL_BYTES) {
      throw new DropRejected(`Dropped files exceed the ${MAX_TOTAL_BYTES} byte total cap.`)
    }
    normalized.push({ rel, content: file.content })
  }
  assertNoPathPrefixCollision(normalized.map((file) => file.rel))

  const root = await mkdtemp(path.join(parent, 'repomix-pack-desk-'))
  const cleanup = () => removeTempDir(root)
  try {
    const rootReal = await realpath(root)
    for (const file of normalized) {
      const destination = await assertInsideRoot(rootReal, file.rel)
      await mkdir(path.dirname(destination), { recursive: true })
      await assertInsideRoot(rootReal, file.rel)
      const handle = await open(destination, 'wx', 0o600)
      try {
        await handle.writeFile(file.content, 'utf8')
      } finally {
        await handle.close()
      }
      const stat = await lstat(destination)
      if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new DropRejected('Symlinks are not accepted.')
      }
      const finalReal = await realpath(destination)
      const prefix = `${rootReal}${path.sep}`
      if (!finalReal.startsWith(prefix)) {
        throw new DropRejected('Dropped path escapes the temp directory.')
      }
    }
    return { root: rootReal, cleanup }
  } catch (error) {
    await cleanup()
    if (error instanceof DropRejected) throw error
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'EEXIST' || code === 'ENOTDIR' || code === 'EISDIR') {
      throw new DropRejected('A dropped path cannot be both a file and a folder.')
    }
    throw error
  }
}

function assertNoPathPrefixCollision(paths: string[]): void {
  const sorted = [...paths].sort()
  for (let index = 0; index < sorted.length; index += 1) {
    const parent = sorted[index] ?? ''
    for (let next = index + 1; next < sorted.length; next += 1) {
      const child = sorted[next] ?? ''
      if (!child.startsWith(parent)) break
      if (child.startsWith(`${parent}/`)) {
        throw new DropRejected(`"${parent}" cannot be both a file and a folder.`)
      }
    }
  }
}
