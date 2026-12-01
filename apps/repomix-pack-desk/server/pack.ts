import { lstat, realpath } from 'node:fs/promises'
import { runPackOnce } from './engine.ts'
import { SAMPLE_DIR } from './paths.ts'
import { DropRejected, stageDroppedFiles } from './sanitize.ts'
import type { DroppedFile, PackControls, PackPayload, TokenSavings } from './types.ts'

async function requireRealDirectory(dir: string, allowedReal: string): Promise<string> {
  const listed = await lstat(dir)
  if (listed.isSymbolicLink()) {
    throw new DropRejected('Symlinks are not accepted.')
  }
  const real = await realpath(dir)
  const allowed = await realpath(allowedReal)
  if (real !== allowed) {
    throw new DropRejected('Refusing to pack a path outside the sample or the staged temp directory.')
  }
  const stat = await lstat(real)
  if (!stat.isDirectory()) {
    throw new DropRejected('Pack source is not a directory.')
  }
  return real
}

function savingsFrom(uncompressed: number, compressed: number): TokenSavings {
  return {
    uncompressedTokens: uncompressed,
    compressedTokens: compressed,
    savedTokens: uncompressed - compressed,
  }
}

export async function packDirectory(
  sourceDir: string,
  allowedReal: string,
  controls: PackControls,
  confineToBaseDir: boolean,
): Promise<PackPayload> {
  const cwd = await requireRealDirectory(sourceDir, allowedReal)
  if (!controls.compress) {
    const plain = await runPackOnce(cwd, { ...controls, compress: false }, confineToBaseDir)
    return { ...plain, compressApplied: false, savings: null, compressError: null }
  }

  const plain = await runPackOnce(cwd, { ...controls, compress: false }, confineToBaseDir)
  try {
    const compressed = await runPackOnce(cwd, controls, confineToBaseDir)
    return {
      ...compressed,
      compressApplied: true,
      savings: savingsFrom(plain.totalTokens, compressed.totalTokens),
      compressError: null,
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Tree-sitter compress failed.'
    return {
      ...plain,
      compressApplied: false,
      savings: null,
      compressError: `Compress failed: ${detail} Showing the uncompressed pack instead. Compress is Repomix’s experimental Tree-sitter extraction.`,
    }
  }
}

export async function packSample(controls: PackControls): Promise<PackPayload> {
  const allowed = await realpath(SAMPLE_DIR)
  return packDirectory(SAMPLE_DIR, allowed, controls, true)
}

export async function withStagedDrop<T>(
  files: DroppedFile[],
  run: (root: string) => Promise<T>,
  parent?: string,
): Promise<T> {
  const staged = await stageDroppedFiles(files, parent)
  try {
    return await run(staged.root)
  } finally {
    await staged.cleanup()
  }
}

export async function packDropped(
  files: DroppedFile[],
  controls: PackControls,
  parent?: string,
): Promise<PackPayload> {
  return withStagedDrop(files, (root) => packDirectory(root, root, controls, true), parent)
}
