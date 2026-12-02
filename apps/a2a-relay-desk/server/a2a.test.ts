import { describe, expect, test, beforeAll, afterAll, beforeEach } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parseSsePayloads, resetDesk, startA2AServer } from './http.ts'
import { AUDIENCE_QUESTION, PRESETS } from './presets.ts'

process.env.A2A_PACE_MS = '0'

const root = join(import.meta.dir, '..')

type RpcEvent = {
  jsonrpc?: string
  result?: {
    statusUpdate?: {
      taskId: string
      contextId: string
      status: { state: string; message?: { role?: string; parts?: { text?: string; kind?: string }[] } }
    }
    artifactUpdate?: { artifact: { parts: { text?: string; kind?: string }[] } }
    task?: { status: { state: string }; artifacts?: { parts: { text?: string; kind?: string }[] }[] }
    kind?: string
  }
}

type TraceResponse = {
  entries: {
    hop: string
    agentId: string
    kind: string
    method: string
    url: string
    payload: { method?: string; result?: RpcEvent['result'] }
  }[]
}

let base = ''
let server: ReturnType<typeof startA2AServer>

beforeAll(() => {
  server = startA2AServer(0)
  base = `http://127.0.0.1:${server.port}`
})

afterAll(() => {
  server.stop(true)
})

beforeEach(() => {
  resetDesk()
})

function userMessage(text: string, taskId?: string, contextId?: string) {
  return {
    messageId: crypto.randomUUID(),
    role: 'ROLE_USER',
    parts: [{ text }],
    ...(taskId ? { taskId } : {}),
    ...(contextId ? { contextId } : {}),
  }
}

async function postRpc(agent: string, method: string, text: string, taskId?: string, contextId?: string) {
  const response = await fetch(`${base}/agents/${agent}/rpc`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: method === 'SendStreamingMessage' ? 'text/event-stream' : 'application/json',
      'x-relay-hop': `test>${agent}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'rpc-1',
      method,
      params: { message: userMessage(text, taskId, contextId) },
    }),
  })
  return response
}

function statesOf(events: RpcEvent[]): string[] {
  return events
    .map((event) => event.result?.statusUpdate?.status.state)
    .filter((state): state is string => Boolean(state))
}

async function traces(): Promise<TraceResponse> {
  const response = await fetch(`${base}/desk/trace`)
  return (await response.json()) as TraceResponse
}

describe('agent cards', () => {
  test('each agent serves a v1.0 JSON-RPC card at the well-known path', async () => {
    for (const agent of ['planner', 'researcher', 'writer'] as const) {
      const response = await fetch(`${base}/agents/${agent}/.well-known/agent-card.json`)
      expect(response.status).toBe(200)
      const card = (await response.json()) as {
        name: string
        description: string
        version: string
        supportedInterfaces: { url: string; protocolBinding: string; protocolVersion: string }[]
        capabilities: { streaming: boolean }
        defaultInputModes: string[]
        defaultOutputModes: string[]
        skills: { id: string; name: string; description: string; tags: string[]; examples?: string[] }[]
      }
      expect(card.name.length).toBeGreaterThan(0)
      expect(card.description.length).toBeGreaterThan(0)
      expect(card.version).toBe('1.0.0')
      expect(card.supportedInterfaces[0]?.protocolBinding).toBe('JSONRPC')
      expect(card.supportedInterfaces[0]?.protocolVersion).toBe('1.0')
      expect(card.supportedInterfaces[0]?.url).toBe(`${base}/agents/${agent}/rpc`)
      expect(card.capabilities.streaming).toBe(true)
      expect(card.defaultInputModes).toContain('text/plain')
      expect(card.defaultOutputModes).toContain('text/plain')
      expect(card.skills[0]?.id).toBeTruthy()
      expect(card.skills[0]?.name).toBeTruthy()
      expect(card.skills[0]?.description).toBeTruthy()
      expect(card.skills[0]?.tags.length).toBeGreaterThan(0)
    }
  })
})

describe('json-rpc methods and task states', () => {
  test('SendMessage returns a completed task with text parts', async () => {
    const response = await postRpc('researcher', 'SendMessage', PRESETS[0].text)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type') ?? '').toContain('application/json')
    const body = (await response.json()) as RpcEvent & { result: { task: NonNullable<RpcEvent['result']>['task'] } }
    expect(body.result.task?.status.state).toBe('TASK_STATE_COMPLETED')
    const text = body.result.task?.artifacts?.[0]?.parts[0]?.text ?? ''
    expect(text).toContain('dense fog')
    expect(body.result.task?.artifacts?.[0]?.parts[0]?.kind).toBeUndefined()
    expect(JSON.stringify(body)).not.toContain('message/send')
    expect(JSON.stringify(body)).not.toContain('"submitted"')
  })

  test('SendStreamingMessage emits statusUpdate events and official states', async () => {
    const response = await postRpc('researcher', 'SendStreamingMessage', PRESETS[0].text)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type') ?? '').toContain('text/event-stream')
    const events = parseSsePayloads(await response.text()) as RpcEvent[]
    expect(events.length).toBeGreaterThan(1)
    for (const event of events) {
      expect(event.jsonrpc).toBe('2.0')
      expect(event.result?.kind).toBeUndefined()
      expect(event.result?.statusUpdate ?? event.result?.artifactUpdate).toBeTruthy()
    }
    const states = statesOf(events)
    expect(states).toContain('TASK_STATE_SUBMITTED')
    expect(states).toContain('TASK_STATE_WORKING')
    expect(states).toContain('TASK_STATE_COMPLETED')
    const blob = JSON.stringify(events)
    expect(blob).not.toContain('message/stream')
    expect(blob).not.toContain('"state":"submitted"')
    expect(blob).not.toContain('"state":"working"')
    expect(blob).not.toContain('"state":"completed"')
    const artifact = events.find((event) => event.result?.artifactUpdate)
    expect(artifact?.result?.artifactUpdate?.artifact.parts[0]?.kind).toBeUndefined()
    expect(artifact?.result?.artifactUpdate?.artifact.parts[0]?.text).toContain('Glass buoys')
  })

  test('legacy method names are not accepted', async () => {
    const response = await postRpc('researcher', 'message/send', 'Hello')
    const body = (await response.json()) as { error: { code: number } }
    expect(body.error.code).toBe(-32601)
  })
})

describe('input required continuation', () => {
  test('a follow-up with the same taskId and contextId completes', async () => {
    const firstResponse = await postRpc('planner', 'SendStreamingMessage', PRESETS[1].text)
    const first = parseSsePayloads(await firstResponse.text()) as RpcEvent[]
    const states = statesOf(first)
    expect(states).toContain('TASK_STATE_SUBMITTED')
    expect(states).toContain('TASK_STATE_WORKING')
    expect(states).toContain('TASK_STATE_INPUT_REQUIRED')
    expect(states).not.toContain('TASK_STATE_COMPLETED')
    const hold = first.find((event) => event.result?.statusUpdate?.status.state === 'TASK_STATE_INPUT_REQUIRED')
    const update = hold?.result?.statusUpdate
    expect(update).toBeTruthy()
    expect(update?.status.message?.role).toBe('ROLE_AGENT')
    expect(update?.status.message?.parts?.[0]?.text).toBe(AUDIENCE_QUESTION)
    const taskId = update?.taskId ?? ''
    const contextId = update?.contextId ?? ''
    expect(taskId).not.toBe('')
    expect(contextId).not.toBe('')

    const secondResponse = await postRpc('planner', 'SendStreamingMessage', 'Dock crew', taskId, contextId)
    const second = parseSsePayloads(await secondResponse.text()) as RpcEvent[]
    expect(statesOf(second)).toContain('TASK_STATE_COMPLETED')
    const done = second.find((event) => event.result?.statusUpdate?.status.state === 'TASK_STATE_COMPLETED')
    expect(done?.result?.statusUpdate?.taskId).toBe(taskId)
    expect(done?.result?.statusUpdate?.contextId).toBe(contextId)
    const briefing = second.find((event) => event.result?.artifactUpdate)?.result?.artifactUpdate?.artifact.parts[0]?.text ?? ''
    expect(briefing).toContain('Dock crew')

    const mismatched = await postRpc('planner', 'SendMessage', 'Visiting pilots', taskId, 'other-context')
    const errorBody = (await mismatched.json()) as { error: { code: number } }
    expect(errorBody.error.code).toBe(-32602)
  })
})

describe('delegation', () => {
  test('the harbor preset calls the researcher over SSE and the writer with SendMessage', async () => {
    const response = await postRpc('planner', 'SendStreamingMessage', PRESETS[0].text)
    const events = parseSsePayloads(await response.text()) as RpcEvent[]
    expect(statesOf(events)).toContain('TASK_STATE_COMPLETED')
    const briefing = events.find((event) => event.result?.artifactUpdate)?.result?.artifactUpdate?.artifact.parts[0]?.text ?? ''
    expect(briefing).toContain('dense fog')

    const log = await traces()
    const requests = log.entries.filter((entry) => entry.kind === 'request')
    const researcher = requests.find((entry) => entry.hop === 'planner>researcher' && entry.method === 'SendStreamingMessage')
    const writer = requests.find((entry) => entry.hop === 'planner>writer' && entry.method === 'SendMessage')
    expect(researcher?.url).toBe(`${base}/agents/researcher/rpc`)
    expect(writer?.url).toBe(`${base}/agents/writer/rpc`)
    expect(researcher?.payload.method).toBe('SendStreamingMessage')
    expect(writer?.payload.method).toBe('SendMessage')
    expect(log.entries.some((entry) => entry.hop === 'planner>researcher' && entry.kind === 'sse')).toBe(true)
    expect(log.entries.some((entry) => entry.hop === 'planner>researcher' && entry.kind === 'card')).toBe(true)
    expect(log.entries.some((entry) => entry.hop === 'planner>writer' && entry.kind === 'card')).toBe(true)
    for (const entry of log.entries) {
      expect(entry.url.startsWith(base)).toBe(true)
    }
    const blob = JSON.stringify(log)
    expect(blob).not.toContain('message/send')
    expect(blob).not.toContain('message/stream')
  })
})

function walk(directory: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(directory)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === 'test-results') continue
    const path = join(directory, entry)
    const info = statSync(path)
    if (info.isDirectory()) files.push(...walk(path))
    else files.push(path)
  }
  return files
}

describe('no secrets and no external model', () => {
  test('client and server sources have no VITE_ secrets or model hosts', () => {
    const files = [...walk(join(root, 'src')), ...walk(join(root, 'server')), join(root, 'index.html'), join(root, 'vite.config.ts')]
    const blob = files
      .filter((file) => !file.endsWith('.test.ts'))
      .map((file) => readFileSync(file, 'utf8'))
      .join('\n')
    expect(blob.includes('VITE_')).toBe(false)
    expect(blob.toLowerCase()).not.toContain('api_key')
    expect(blob.toLowerCase()).not.toContain('openai')
    expect(blob.toLowerCase()).not.toContain('anthropic')
    expect(blob).not.toContain('generativelanguage')
    expect(blob).not.toMatch(/fetch\(\s*['"]https?:/)
    expect(readFileSync(join(root, 'src/lib/presets.ts'), 'utf8')).toContain(PRESETS[0].text)
    expect(readFileSync(join(root, 'src/lib/presets.ts'), 'utf8')).toContain(PRESETS[1].text)
    expect(readFileSync(join(root, 'src/lib/presets.ts'), 'utf8')).toContain(PRESETS[2].text)
  })
})
