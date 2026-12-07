import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCli } from 'repomix'

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sample = path.join(appRoot, 'sample-repo')
const outDir = path.join(appRoot, 'precomputed')
const output = path.join(outDir, 'repomix-output.xml')

await mkdir(outDir, { recursive: true })
const result = await runCli(['.'], sample, {
  style: 'xml',
  compress: false,
  output,
  quiet: true,
  tokenCountEncoding: 'o200k_base',
  skipLocalConfig: true,
  skipGlobalConfig: true,
  confineToBaseDir: true,
})

if (!result || !('packResult' in result)) {
  throw new Error('Repomix did not return a pack result.')
}

const pack = result.packResult
const metrics = {
  style: 'xml',
  compress: false,
  encoding: 'o200k_base',
  filename: 'repomix-output.xml',
  totalFiles: pack.totalFiles,
  totalCharacters: pack.totalCharacters,
  totalTokens: pack.totalTokens,
  fileCharCounts: pack.fileCharCounts,
  fileTokenCounts: pack.fileTokenCounts,
}

await writeFile(path.join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`)
console.log(`Wrote precomputed pack (${pack.totalFiles} files, ${pack.totalTokens} tokens).`)
