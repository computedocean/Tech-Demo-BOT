import { describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { SAMPLE_DIR, WORKER_PATH } from './paths.ts'

describe('node pack worker', () => {
  test('Node 22 returns a pack result for the sample without a remote option', async () => {
    const work = await mkdtemp(path.join(os.tmpdir(), 'repomix-pack-desk-worker-'))
    const output = path.join(work, 'repomix-output.txt')
    const resultPath = path.join(work, 'pack-result.json')
    try {
      await runNode({
        cwd: SAMPLE_DIR,
        resultPath,
        options: {
          style: 'plain',
          compress: false,
          output,
          quiet: true,
          tokenCountEncoding: 'o200k_base',
          skipLocalConfig: true,
          skipGlobalConfig: true,
          confineToBaseDir: true,
        },
      })
      const parsed = JSON.parse(await readFile(resultPath, 'utf8')) as {
        totalTokens: number
        output: string
        fileTokenCounts: Record<string, number>
      }
      expect(parsed.totalTokens).toBeGreaterThan(0)
      expect(parsed.output).toContain('Pebble Board')
      expect(parsed.fileTokenCounts['src/App.tsx']).toBeGreaterThan(0)
    } finally {
      await rm(work, { recursive: true, force: true })
    }
  })
})

function runNode(payload: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('node', [WORKER_PATH], { stdio: ['pipe', 'pipe', 'pipe'] })
    let stderr = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(stderr || `node worker exited ${code}`))
    })
    child.stdin.end(JSON.stringify(payload))
  })
}
