import { spawn } from 'node:child_process'
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { CliOptions, PackResult } from 'repomix'
import { buildCliOptions, outputFilename } from './options.ts'
import { WORKER_PATH } from './paths.ts'
import type { PackControls, PackMetrics, PackStyle } from './types.ts'

type RunCli = (
  directories: string[],
  cwd: string,
  options: CliOptions,
) => Promise<{ packResult: PackResult } | void>

let runCliInProcess: RunCli | null = null
let useNodeChild = false

function mapPack(pack: PackResult, output: string): PackMetrics & { output: string } {
  return {
    totalFiles: pack.totalFiles,
    totalCharacters: pack.totalCharacters,
    totalTokens: pack.totalTokens,
    fileCharCounts: pack.fileCharCounts,
    fileTokenCounts: pack.fileTokenCounts,
    skippedFiles: pack.skippedFiles.map((file) => ({ path: file.path, reason: file.reason })),
    suspiciousFiles: pack.suspiciousFilesResults.map((file) => ({
      path: file.filePath,
      messages: file.messages,
    })),
    output,
  }
}

async function loadRunCli(): Promise<RunCli | null> {
  if (useNodeChild) return null
  if (runCliInProcess) return runCliInProcess
  try {
    const mod = await import('repomix')
    runCliInProcess = mod.runCli as RunCli
    return runCliInProcess
  } catch (error) {
    useNodeChild = true
    const message = error instanceof Error ? error.message : 'unknown load error'
    console.warn(`[pack-desk] repomix did not load in this runtime (${message}). Packing with Node.`)
    return null
  }
}

function runNodeWorker(cwd: string, options: CliOptions, resultPath: string): Promise<PackMetrics & { output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('node', [WORKER_PATH], { stdio: ['pipe', 'pipe', 'pipe'] })
    let stderr = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || `Node pack worker exited with code ${code}.`))
        return
      }
      readFile(resultPath, 'utf8')
        .then((text) => resolve(JSON.parse(text) as PackMetrics & { output: string }))
        .catch(reject)
    })
    child.stdin.end(JSON.stringify({ cwd, options, resultPath }))
  })
}

export async function runPackOnce(
  sourceDir: string,
  controls: PackControls,
  confineToBaseDir: boolean,
): Promise<PackMetrics & { output: string; filename: string; style: PackStyle }> {
  const cwd = await realpath(sourceDir)
  const work = await mkdtemp(path.join(os.tmpdir(), 'repomix-pack-desk-out-'))
  const filename = outputFilename(controls.style)
  const outputPath = path.join(work, filename)
  const resultPath = path.join(work, 'pack-result.json')
  const options = buildCliOptions(controls, outputPath, confineToBaseDir)
  try {
    const runCli = await loadRunCli()
    let mapped: PackMetrics & { output: string }
    if (runCli) {
      const result = await runCli(['.'], cwd, options)
      if (!result || !('packResult' in result)) {
        throw new Error('Repomix did not return a pack result.')
      }
      const output = await readFile(outputPath, 'utf8')
      mapped = mapPack(result.packResult, output)
    } else {
      mapped = await runNodeWorker(cwd, options, resultPath)
    }
    if (!mapped.output.trim()) {
      throw new Error('Repomix wrote an empty output file.')
    }
    return { ...mapped, filename, style: controls.style }
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

export function resetEngineForTests(): void {
  runCliInProcess = null
  useNodeChild = false
}
