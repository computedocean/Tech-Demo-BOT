export const AGENT_IDS = ['planner', 'researcher', 'writer'] as const

export type AgentId = (typeof AGENT_IDS)[number]

export type TaskState =
  | 'TASK_STATE_SUBMITTED'
  | 'TASK_STATE_WORKING'
  | 'TASK_STATE_INPUT_REQUIRED'
  | 'TASK_STATE_COMPLETED'
  | 'TASK_STATE_FAILED'
  | 'TASK_STATE_CANCELED'
  | 'TASK_STATE_REJECTED'
  | 'TASK_STATE_AUTH_REQUIRED'

export type Role = 'ROLE_USER' | 'ROLE_AGENT'

export type TextPart = {
  text: string
  mediaType?: string
}

export type Message = {
  messageId: string
  role: Role
  parts: TextPart[]
  contextId?: string
  taskId?: string
}

export type TaskStatus = {
  state: TaskState
  timestamp: string
  message?: Message
}

export type Artifact = {
  artifactId: string
  name: string
  parts: TextPart[]
}

export type Task = {
  id: string
  contextId: string
  status: TaskStatus
  artifacts?: Artifact[]
}

export type StatusUpdate = {
  taskId: string
  contextId: string
  status: TaskStatus
}

export type ArtifactUpdate = {
  taskId: string
  contextId: string
  artifact: Artifact
  lastChunk?: boolean
}

export type StreamResult = {
  statusUpdate?: StatusUpdate
  artifactUpdate?: ArtifactUpdate
}

export type JsonRpcId = string | number | null

export type TraceKind = 'request' | 'sse' | 'response' | 'card'

export type TraceEntry = {
  id: string
  at: string
  hop: string
  agentId: AgentId
  kind: TraceKind
  method: string
  url: string
  payload: unknown
}

export function isAgentId(value: string): value is AgentId {
  return (AGENT_IDS as readonly string[]).includes(value)
}

export function textOf(message: { parts?: { text?: string }[] } | undefined): string {
  if (!message?.parts) return ''
  return message.parts
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('\n')
    .trim()
}

export function nowIso(): string {
  return new Date().toISOString()
}
