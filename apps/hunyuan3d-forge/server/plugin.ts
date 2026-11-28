import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'
import { handleGenerateRequest } from './live.ts'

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

function serverEnv() {
  return {
    HUNYUAN3D_API_BASE: process.env.HUNYUAN3D_API_BASE,
    HUNYUAN3D_API_TOKEN: process.env.HUNYUAN3D_API_TOKEN,
  }
}

const middleware: Connect.NextHandleFunction = async (req, res, next) => {
  const url = req.url?.split('?')[0]
  if (url !== '/api/generate' || req.method !== 'POST') {
    next()
    return
  }
  try {
    const raw = await readBody(req, 4 * 1024 * 1024)
    const body: unknown = JSON.parse(raw.toString('utf8'))
    const result = await handleGenerateRequest(body, serverEnv(), (input, init) => fetch(input, init))
    sendJson(res, result.status, result.json)
  } catch {
    sendJson(res, 400, { mode: 'error', error: 'Could not read the request.', notice: '' })
  }
}

export function forgePlugin(): Plugin {
  return {
    name: 'hunyuan3d-forge',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
