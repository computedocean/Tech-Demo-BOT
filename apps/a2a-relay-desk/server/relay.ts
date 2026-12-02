import { agentCard } from './cards.ts'
import { briefingFrom, researchNotes } from './content.ts'
import { AUDIENCE_QUESTION, asksForAudience } from './presets.ts'
import { nowIso, textOf, type AgentId, type Artifact, type Message, type StreamResult, type Task } from './protocol.ts'
import { addTrace, getTask, saveTask, waitPace, type TaskRecord } from './store.ts'

export class RpcError extends Error {
  code: number

  constructor(code: number, message: string) {
    super(message)
    this.code = code
    this.name = 'RpcError'
  }
}

function agentMessage(record: TaskRecord, text: string): Message {
  return {
    messageId: crypto.randomUUID(),
    role: 'ROLE_AGENT',
    contextId: record.contextId,
    taskId: record.id,
    parts: [{ text, mediaType: 'text/plain' }],
  }
}

function statusResult(record: TaskRecord): StreamResult {
  return {
    statusUpdate: {
      taskId: record.id,
      contextId: record.contextId,
      status: {
        state: record.state,
        timestamp: nowIso(),
        ...(record.statusMessage
          ? { message: agentMessage(record, record.statusMessage) }
          : {}),
      },
    },
  }
}

function artifactResult(record: TaskRecord): StreamResult {
  return {
    artifactUpdate: {
      taskId: record.id,
      contextId: record.contextId,
      lastChunk: true,
      artifact: toArtifact(record),
    },
  }
}

function toArtifact(record: TaskRecord): Artifact {
  return {
    artifactId: record.artifactId,
    name: record.artifactName ?? 'Note',
    parts: [{ text: record.artifactText ?? '', mediaType: 'text/plain' }],
  }
}

export function toTask(record: TaskRecord): Task {
  return {
    id: record.id,
    contextId: record.contextId,
    status: {
      state: record.state,
      timestamp: nowIso(),
      ...(record.statusMessage ? { message: agentMessage(record, record.statusMessage) } : {}),
    },
    ...(record.artifactText
      ? { artifacts: [toArtifact(record)] }
      : {}),
  }
}

function openTask(agentId: AgentId, message: Message): { record: TaskRecord; created: boolean } {
  if (message.taskId) {
    const existing = getTask(message.taskId)
    if (!existing || existing.agentId !== agentId) {
      throw new RpcError(-32001, 'Task not found')
    }
    if (message.contextId && message.contextId !== existing.contextId) {
      throw new RpcError(-32602, 'Invalid parameters')
    }
    if (
      existing.state === 'TASK_STATE_COMPLETED' ||
      existing.state === 'TASK_STATE_FAILED' ||
      existing.state === 'TASK_STATE_CANCELED' ||
      existing.state === 'TASK_STATE_REJECTED'
    ) {
      throw new RpcError(-32602, 'Invalid parameters')
    }
    existing.userTurns += 1
    saveTask(existing)
    return { record: existing, created: false }
  }

  const record: TaskRecord = {
    id: crypto.randomUUID(),
    contextId: message.contextId ?? crypto.randomUUID(),
    agentId,
    state: 'TASK_STATE_SUBMITTED',
    userText: textOf(message),
    artifactId: crypto.randomUUID(),
    userTurns: 1,
  }
  saveTask(record)
  return { record, created: true }
}

function userMessage(text: string): Message {
  return {
    messageId: crypto.randomUUID(),
    role: 'ROLE_USER',
    parts: [{ text, mediaType: 'text/plain' }],
  }
}

function assertLocalUrl(url: string, origin: string): void {
  const target = new URL(url)
  if (target.origin !== origin) {
    throw new RpcError(-32603, 'Internal error')
  }
}

async function discoverRpc(origin: string, agentId: AgentId, hop: string): Promise<string> {
  const cardUrl = `${origin}/agents/${agentId}/.well-known/agent-card.json`
  const response = await fetch(cardUrl, { headers: { accept: 'application/json' } })
  if (!response.ok) throw new RpcError(-32603, 'Internal error')
  const card = (await response.json()) as {
    supportedInterfaces?: { url?: string; protocolBinding?: string; protocolVersion?: string }[]
  }
  addTrace({
    hop,
    agentId,
    kind: 'card',
    method: 'GET',
    url: cardUrl,
    payload: card,
  })
  const face = card.supportedInterfaces?.[0]
  if (!face?.url || face.protocolBinding !== 'JSONRPC' || face.protocolVersion !== '1.0') {
    throw new RpcError(-32603, 'Internal error')
  }
  assertLocalUrl(face.url, origin)
  return face.url
}

function parseSse(raw: string): { result?: StreamResult & { task?: Task } }[] {
  const events: { result?: StreamResult & { task?: Task } }[] = []
  for (const block of raw.split('\n\n')) {
    const line = block
      .split('\n')
      .map((item) => item.trim())
      .find((item) => item.startsWith('data:'))
    if (!line) continue
    const data = line.slice(5).trim()
    if (!data) continue
    events.push(JSON.parse(data) as { result?: StreamResult & { task?: Task } })
  }
  return events
}

function artifactTextFrom(result: { artifactUpdate?: StreamResult['artifactUpdate']; task?: Task } | undefined): string {
  const parts = result?.artifactUpdate?.artifact.parts ?? result?.task?.artifacts?.[0]?.parts ?? []
  return parts.map((part) => part.text).join('\n').trim()
}

async function callStreaming(origin: string, agentId: AgentId, text: string): Promise<string> {
  const hop = `planner>${agentId}`
  const url = await discoverRpc(origin, agentId, hop)
  const body = {
    jsonrpc: '2.0',
    id: crypto.randomUUID(),
    method: 'SendStreamingMessage',
    params: { message: userMessage(text) },
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'text/event-stream',
      'x-relay-hop': hop,
    },
    body: JSON.stringify(body),
  })
  const raw = await response.text()
  if (!response.ok) throw new RpcError(-32603, 'Internal error')
  const events = parseSse(raw)
  let notes = ''
  let state = ''
  for (const event of events) {
    if (event.result?.artifactUpdate) notes = artifactTextFrom(event.result)
    if (event.result?.statusUpdate) state = event.result.statusUpdate.status.state
  }
  if (state !== 'TASK_STATE_COMPLETED' || notes.length === 0) {
    throw new RpcError(-32603, 'Internal error')
  }
  return notes
}

async function callMessage(origin: string, agentId: AgentId, text: string): Promise<string> {
  const hop = `planner>${agentId}`
  const url = await discoverRpc(origin, agentId, hop)
  const body = {
    jsonrpc: '2.0',
    id: crypto.randomUUID(),
    method: 'SendMessage',
    params: { message: userMessage(text) },
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      'x-relay-hop': hop,
    },
    body: JSON.stringify(body),
  })
  const payload = (await response.json()) as { result?: { task?: Task } }
  const notes = artifactTextFrom(payload.result)
  const state = payload.result?.task?.status.state
  if (!response.ok || state !== 'TASK_STATE_COMPLETED' || notes.length === 0) {
    throw new RpcError(-32603, 'Internal error')
  }
  return notes
}

async function* plan(record: TaskRecord, message: Message, origin: string): AsyncGenerator<StreamResult> {
  if (asksForAudience(record.userText) && !record.audience) {
    if (record.userTurns === 1) {
      record.state = 'TASK_STATE_INPUT_REQUIRED'
      record.statusMessage = AUDIENCE_QUESTION
      saveTask(record)
      yield statusResult(record)
      return
    }
    record.audience = textOf(message)
  }

  record.state = 'TASK_STATE_WORKING'
  record.statusMessage = record.audience
    ? `Audience noted: ${record.audience}. Asking the researcher, then the writer.`
    : 'Asking the researcher for watch notes, then the writer for a briefing.'
  saveTask(record)
  yield statusResult(record)

  try {
    const researchPrompt = record.audience
      ? `${record.userText}\nAudience: ${record.audience}`
      : record.userText
    const notes = await callStreaming(origin, 'researcher', researchPrompt)

    record.statusMessage = 'Research notes are in. Asking the writer.'
    saveTask(record)
    yield statusResult(record)

    const briefing = await callMessage(
      origin,
      'writer',
      `Write a short watch briefing from these research notes:\n\n${notes}`,
    )
    record.artifactText = briefing
    record.artifactName = 'Relay briefing'
    record.state = 'TASK_STATE_COMPLETED'
    record.statusMessage = undefined
    saveTask(record)
    yield artifactResult(record)
    await waitPace()
    yield statusResult(record)
  } catch {
    record.state = 'TASK_STATE_FAILED'
    record.statusMessage = 'The relay stopped before a briefing was ready.'
    saveTask(record)
    yield statusResult(record)
  }
}

function specialistText(agentId: AgentId, message: Message): string {
  const text = textOf(message)
  if (agentId === 'researcher') return researchNotes(text)
  return briefingFrom(text)
}

export async function* runTurn(
  agentId: AgentId,
  message: Message,
  origin: string,
): AsyncGenerator<StreamResult> {
  const { record, created } = openTask(agentId, message)

  if (created) {
    record.state = 'TASK_STATE_SUBMITTED'
    record.statusMessage = undefined
    saveTask(record)
    yield statusResult(record)
    await waitPace()
  }

  record.state = 'TASK_STATE_WORKING'
  record.statusMessage =
    agentId === 'planner'
      ? 'Reading the request.'
      : agentId === 'researcher'
        ? 'Pulling the synthetic watch notes.'
        : 'Drafting the watch briefing.'
  saveTask(record)
  yield statusResult(record)
  await waitPace()

  if (agentId === 'planner') {
    yield* plan(record, message, origin)
    return
  }

  record.artifactText = specialistText(agentId, message)
  record.artifactName = agentId === 'researcher' ? 'Research notes' : 'Watch briefing'
  saveTask(record)
  yield artifactResult(record)
  await waitPace()
  record.state = 'TASK_STATE_COMPLETED'
  record.statusMessage = undefined
  saveTask(record)
  yield statusResult(record)
}

export function validateMessage(message: Message | undefined): asserts message is Message {
  if (!message || message.role !== 'ROLE_USER' || typeof message.messageId !== 'string' || message.messageId.length === 0) {
    throw new RpcError(-32602, 'Invalid parameters')
  }
  if (!Array.isArray(message.parts) || message.parts.length === 0) {
    throw new RpcError(-32602, 'Invalid parameters')
  }
  const hasText = message.parts.some((part) => typeof part.text === 'string' && part.text.trim().length > 0)
  if (!hasText) throw new RpcError(-32602, 'Invalid parameters')
}

export { agentCard }
