import { agentCard } from './cards.ts'
import { isAgentId, type AgentId, type JsonRpcId, type Message, type StreamResult } from './protocol.ts'
import { RpcError, runTurn, toTask, validateMessage } from './relay.ts'
import { addTrace, getTask, listTraces, resetDesk } from './store.ts'

export { resetDesk }

type RpcBody = {
  jsonrpc?: string
  id?: JsonRpcId
  method?: string
  params?: { message?: Message }
}

const AGENT_PATH = /^\/agents\/(planner|researcher|writer)\/(.+)$/

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    },
  })
}

function rpcError(id: JsonRpcId, code: number, message: string): Response {
  return json({ jsonrpc: '2.0', id, error: { code, message } })
}

function publicOrigin(request: Request): string {
  const host = request.headers.get('host')
  const proto = (request.headers.get('x-forwarded-proto') ?? 'http').split(',')[0]?.trim() || 'http'
  if (!host) return new URL(request.url).origin
  return `${proto}://${host}`
}

function hopFor(request: Request, agentId: AgentId): string {
  const header = request.headers.get('x-relay-hop')?.trim()
  if (header && /^[a-z>]+$/.test(header) && header.endsWith(`>${agentId}`)) return header
  return `client>${agentId}`
}

export function parseSsePayloads(raw: string): unknown[] {
  const events: unknown[] = []
  for (const block of raw.split('\n\n')) {
    const line = block
      .split('\n')
      .map((item) => item.trim())
      .find((item) => item.startsWith('data:'))
    if (!line) continue
    const data = line.slice(5).trim()
    if (!data) continue
    events.push(JSON.parse(data))
  }
  return events
}

async function handleRpc(request: Request, agentId: AgentId, origin: string): Promise<Response> {
  const url = `${origin}${new URL(request.url).pathname}`
  const hop = hopFor(request, agentId)
  let body: RpcBody
  try {
    body = (await request.json()) as RpcBody
  } catch {
    return rpcError(null, -32700, 'Invalid JSON payload')
  }
  const id = body.id ?? null
  if (body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return rpcError(id, -32600, 'Request payload validation error')
  }

  addTrace({
    hop,
    agentId,
    kind: 'request',
    method: body.method,
    url,
    payload: body,
  })

  if (body.method !== 'SendMessage' && body.method !== 'SendStreamingMessage') {
    const error = rpcError(id, -32601, 'Method not found')
    addTrace({
      hop,
      agentId,
      kind: 'response',
      method: body.method,
      url,
      payload: { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } },
    })
    return error
  }

  try {
    validateMessage(body.params?.message)
  } catch (error) {
    const code = error instanceof RpcError ? error.code : -32602
    const message = error instanceof RpcError ? error.message : 'Invalid parameters'
    const errorBody = { jsonrpc: '2.0', id, error: { code, message } }
    addTrace({ hop, agentId, kind: 'response', method: body.method, url, payload: errorBody })
    return json(errorBody)
  }

  const message = body.params?.message as Message

  if (body.method === 'SendMessage') {
    try {
      let lastRecordId = ''
      for await (const event of runTurn(agentId, message, origin)) {
        lastRecordId = event.statusUpdate?.taskId ?? event.artifactUpdate?.taskId ?? lastRecordId
      }
      const record = getTask(lastRecordId)
      if (!record) return rpcError(id, -32603, 'Internal error')
      const payload = { jsonrpc: '2.0', id, result: { task: toTask(record) } }
      addTrace({ hop, agentId, kind: 'response', method: body.method, url, payload })
      return json(payload)
    } catch (error) {
      const code = error instanceof RpcError ? error.code : -32603
      const messageText = error instanceof RpcError ? error.message : 'Internal error'
      const errorBody = { jsonrpc: '2.0', id, error: { code, message: messageText } }
      addTrace({ hop, agentId, kind: 'response', method: body.method, url, payload: errorBody })
      return json(errorBody)
    }
  }

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (result: StreamResult) => {
        const payload = { jsonrpc: '2.0', id, result }
        addTrace({ hop, agentId, kind: 'sse', method: 'SendStreamingMessage', url, payload })
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
      }
      try {
        for await (const event of runTurn(agentId, message, origin)) {
          send(event)
        }
      } catch (error) {
        const code = error instanceof RpcError ? error.code : -32603
        const messageText = error instanceof RpcError ? error.message : 'Internal error'
        const payload = { jsonrpc: '2.0', id, error: { code, message: messageText } }
        addTrace({ hop, agentId, kind: 'sse', method: 'SendStreamingMessage', url, payload })
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
      } finally {
        controller.close()
      }
    },
  })
  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
      'access-control-allow-origin': '*',
    },
  })
}

export async function handleRequest(request: Request): Promise<Response> {
  const url = new URL(request.url)
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'content-type, accept, x-relay-hop',
      },
    })
  }

  if (url.pathname === '/desk/trace' && request.method === 'GET') {
    return json({ entries: listTraces() })
  }
  if (url.pathname === '/desk/reset' && request.method === 'POST') {
    resetDesk()
    return json({ ok: true })
  }

  const match = AGENT_PATH.exec(url.pathname)
  if (!match || !isAgentId(match[1])) return json({ error: 'not found' }, 404)
  const agentId = match[1]
  const rest = match[2]
  const origin = publicOrigin(request)

  if (request.method === 'GET' && rest === '.well-known/agent-card.json') {
    return json(agentCard(agentId, origin))
  }
  if (request.method === 'POST' && rest === 'rpc') {
    return handleRpc(request, agentId, origin)
  }
  return json({ error: 'not found' }, 404)
}

export function startA2AServer(port: number) {
  return Bun.serve({
    hostname: '127.0.0.1',
    port,
    idleTimeout: 30,
    fetch: (request) => handleRequest(request),
  })
}
