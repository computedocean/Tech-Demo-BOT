import type { AgentId, TaskState, TraceEntry, TraceKind } from './protocol.ts'

export type TaskRecord = {
  id: string
  contextId: string
  agentId: AgentId
  state: TaskState
  userText: string
  audience?: string
  statusMessage?: string
  artifactId: string
  artifactName?: string
  artifactText?: string
  userTurns: number
}

const tasks = new Map<string, TaskRecord>()
const traces: TraceEntry[] = []
let traceSeq = 0

export function resetDesk(): void {
  tasks.clear()
  traces.length = 0
  traceSeq = 0
}

export function getTask(id: string): TaskRecord | undefined {
  return tasks.get(id)
}

export function saveTask(record: TaskRecord): void {
  tasks.set(record.id, record)
}

export function addTrace(entry: Omit<TraceEntry, 'id' | 'at'> & { at?: string }): TraceEntry {
  traceSeq += 1
  const stored: TraceEntry = {
    id: `trace-${traceSeq}`,
    at: entry.at ?? new Date().toISOString(),
    hop: entry.hop,
    agentId: entry.agentId,
    kind: entry.kind,
    method: entry.method,
    url: entry.url,
    payload: entry.payload,
  }
  traces.push(stored)
  return stored
}

export function listTraces(): TraceEntry[] {
  return traces.slice()
}

export function paceMs(): number {
  const raw = process.env.A2A_PACE_MS
  if (raw === undefined || raw === '') return 280
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0 ? value : 280
}

export async function waitPace(): Promise<void> {
  const ms = paceMs()
  if (ms === 0) return
  await new Promise((resolve) => setTimeout(resolve, ms))
}

export type { TraceKind }
