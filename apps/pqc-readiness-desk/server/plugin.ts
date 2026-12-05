import type { IncomingMessage, ServerResponse } from "node:http"
import type { Connect, Plugin } from "vite"
import { runScan } from "./scan.ts"

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("content-type", "application/json; charset=utf-8")
  res.end(JSON.stringify(body))
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buf.length
    if (size > 16_384) throw new Error("Request body is too large.")
    chunks.push(buf)
  }
  const text = Buffer.concat(chunks).toString("utf8")
  if (!text.trim()) return {}
  return JSON.parse(text) as unknown
}

export function pqcPlugin(): Plugin {
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url?.split("?")[0]
    if (url !== "/api/scan") {
      next()
      return
    }
    if (req.method !== "POST") {
      send(res, 405, { ok: false, error: "Use POST." })
      return
    }
    void readJson(req)
      .then(async (body) => {
        const result = await runScan(body)
        send(res, result.status, result.body)
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Bad request."
        send(res, 400, { ok: false, error: message })
      })
  }

  return {
    name: "pqc-readiness-desk",
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
