import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'
import { handleExtractRequest } from './live.ts'

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer | string) => {
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
      size += buffer.length
      if (size > limit) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(buffer)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

const middleware: Connect.NextHandleFunction = async (req, res, next) => {
  const url = req.url?.split('?')[0]
  if (url !== '/api/extract' || req.method !== 'POST') {
    next()
    return
  }
  try {
    const raw = await readBody(req, 1_000_000)
    const body: unknown = JSON.parse(raw.toString('utf8'))
    const result = await handleExtractRequest(body, process.env)
    sendJson(res, result.status, result.json)
  } catch {
    sendJson(res, 400, { ok: false, code: 'invalid', error: 'Could not read the request.' })
  }
}

export function groundingPlugin(): Plugin {
  return {
    name: 'langextract-grounding-lab',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
