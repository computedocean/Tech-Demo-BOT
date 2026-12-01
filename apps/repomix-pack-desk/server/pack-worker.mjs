import { readFile, writeFile } from 'node:fs/promises'
import { runCli } from 'repomix'

const raw = await new Promise((resolve, reject) => {
  const chunks = []
  process.stdin.on('data', (chunk) => chunks.push(chunk))
  process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
  process.stdin.on('error', reject)
})

const payload = JSON.parse(raw)
if (payload.remote || payload.options?.remote || payload.options?.mcp) {
  throw new Error('Remote packing is disabled.')
}

const options = { ...payload.options }
delete options.remote
delete options.remoteBranch
delete options.mcp

const result = await runCli(['.'], payload.cwd, options)
if (!result || !result.packResult) {
  throw new Error('Repomix did not return a pack result.')
}

const pack = result.packResult
const output = await readFile(options.output, 'utf8')
await writeFile(
  payload.resultPath,
  JSON.stringify({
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
  }),
)
