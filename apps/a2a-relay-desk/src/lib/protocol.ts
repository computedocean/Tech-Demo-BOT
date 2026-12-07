export type AgentCard = {
  name: string
  description: string
  version: string
  supportedInterfaces: { url: string; protocolBinding: string; protocolVersion: string }[]
  capabilities: { streaming?: boolean }
  defaultInputModes: string[]
  defaultOutputModes: string[]
  skills: {
    id: string
    name: string
    description: string
    tags: string[]
    examples?: string[]
  }[]
}

export type TraceEntry = {
  id: string
  at: string
  hop: string
  agentId: string
  kind: 'request' | 'sse' | 'response' | 'card'
  method: string
  url: string
  payload: {
    method?: string
    result?: {
      task?: { status?: { state?: string; timestamp?: string; message?: { parts?: { text?: string }[] } } }
      statusUpdate?: {
        status?: { state?: string; timestamp?: string; message?: { parts?: { text?: string }[] } }
      }
    }
    error?: { message?: string }
  }
}

export type TimelineRow = {
  id: string
  agentId: string
  state: string
  timestamp: string
  detail: string
}

export type LiveTurn = {
  taskId: string
  contextId: string
  state: string
  question: string
  briefing: string
}

function messageText(message: { parts?: { text?: string }[] } | undefined): string {
  return message?.parts?.map((part) => part.text ?? '').join('\n').trim() ?? ''
}

export function timelineFromTraces(entries: TraceEntry[]): TimelineRow[] {
  const rows: TimelineRow[] = []
  for (const entry of entries) {
    const update = entry.payload.result?.statusUpdate
    if (entry.kind === 'sse' && update?.status?.state) {
      rows.push({
        id: entry.id,
        agentId: entry.agentId,
        state: update.status.state,
        timestamp: update.status.timestamp ?? entry.at,
        detail: messageText(update.status.message),
      })
    }
    const task = entry.payload.result?.task
    if (entry.kind === 'response' && task?.status?.state) {
      rows.push({
        id: entry.id,
        agentId: entry.agentId,
        state: task.status.state,
        timestamp: task.status.timestamp ?? entry.at,
        detail: messageText(task.status.message),
      })
    }
  }
  return rows
}

export async function readEventStream(
  response: Response,
  onEvent: (event: {
    result?: {
      statusUpdate?: {
        taskId: string
        contextId: string
        status: { state: string; message?: { parts?: { text?: string }[] } }
      }
      artifactUpdate?: { artifact: { parts: { text?: string }[] } }
    }
    error?: { message?: string }
  }) => void,
): Promise<void> {
  const reader = response.body?.getReader()
  if (!reader) return
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const blocks = buffer.split('\n\n')
    buffer = blocks.pop() ?? ''
    for (const block of blocks) {
      const line = block
        .split('\n')
        .map((item) => item.trim())
        .find((item) => item.startsWith('data:'))
      if (!line) continue
      const data = line.slice(5).trim()
      if (!data) continue
      onEvent(JSON.parse(data) as Parameters<typeof onEvent>[0])
    }
  }
}
