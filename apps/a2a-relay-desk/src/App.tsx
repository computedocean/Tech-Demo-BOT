import { useCallback, useEffect, useState } from 'react'
import { Composer } from '@/components/composer'
import { DeskFooter } from '@/components/desk-footer'
import { DiscoveryPanel } from '@/components/discovery-panel'
import { Inspector } from '@/components/inspector'
import { Timeline } from '@/components/timeline'
import { Badge } from '@/components/ui/badge'
import type { AgentCard, LiveTurn, TraceEntry } from '@/lib/protocol'
import { readEventStream, timelineFromTraces } from '@/lib/protocol'

const AGENTS = ['planner', 'researcher', 'writer'] as const

function emptyLive(): LiveTurn {
  return { taskId: '', contextId: '', state: '', question: '', briefing: '' }
}

export default function App() {
  const [cards, setCards] = useState<Record<string, AgentCard | undefined>>({})
  const [cardError, setCardError] = useState('')
  const [traces, setTraces] = useState<TraceEntry[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [prompt, setPrompt] = useState('')
  const [reply, setReply] = useState('Dock crew')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [live, setLive] = useState<LiveTurn | null>(null)

  const loadCards = useCallback(async () => {
    try {
      const next: Record<string, AgentCard> = {}
      for (const agent of AGENTS) {
        const response = await fetch(`/agents/${agent}/.well-known/agent-card.json`)
        if (!response.ok) throw new Error('Agent Card request failed')
        next[agent] = (await response.json()) as AgentCard
      }
      setCards(next)
      setCardError('')
    } catch {
      setCardError('Could not load the Agent Cards from this dev server.')
    }
  }, [])

  const loadTraces = useCallback(async () => {
    const response = await fetch('/desk/trace')
    if (!response.ok) return
    const body = (await response.json()) as { entries: TraceEntry[] }
    setTraces(body.entries)
  }, [])

  useEffect(() => {
    void loadCards()
  }, [loadCards])

  useEffect(() => {
    void loadTraces()
    const timer = window.setInterval(() => {
      void loadTraces()
    }, 300)
    return () => window.clearInterval(timer)
  }, [loadTraces])

  async function send(text: string, continueTurn: boolean) {
    const planner = cards.planner
    const url = planner?.supportedInterfaces[0]?.url
    if (!url) {
      setError('The planner card is not loaded yet.')
      return
    }
    setBusy(true)
    setError('')
    setPrompt(text)
    if (!continueTurn) setLive(emptyLive())
    const message = {
      messageId: crypto.randomUUID(),
      role: 'ROLE_USER' as const,
      parts: [{ text }],
      ...(continueTurn && live?.taskId ? { taskId: live.taskId, contextId: live.contextId } : {}),
    }
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'text/event-stream',
          'x-relay-hop': 'desk>planner',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: crypto.randomUUID(),
          method: 'SendStreamingMessage',
          params: { message },
        }),
      })
      if (!response.ok) throw new Error('The planner did not accept the message.')
      await readEventStream(response, (event) => {
        if (event.error?.message) {
          setError(event.error.message)
          return
        }
        const update = event.result?.statusUpdate
        if (update) {
          setLive((current) => ({
            taskId: update.taskId,
            contextId: update.contextId,
            state: update.status.state,
            question:
              update.status.state === 'TASK_STATE_INPUT_REQUIRED'
                ? (update.status.message?.parts?.map((part) => part.text ?? '').join('\n') ?? '')
                : (current?.question ?? ''),
            briefing: current?.briefing ?? '',
          }))
        }
        const artifact = event.result?.artifactUpdate
        if (artifact) {
          const briefing = artifact.artifact.parts.map((part) => part.text ?? '').join('\n')
          setLive((current) => ({
            ...(current ?? emptyLive()),
            briefing,
          }))
        }
      })
      await loadTraces()
    } catch {
      setError('The planner stream stopped before the desk could read it.')
    } finally {
      setBusy(false)
    }
  }

  async function clearDesk() {
    await fetch('/desk/reset', { method: 'POST' })
    setTraces([])
    setSelectedId('')
    setLive(null)
    setError('')
    setPrompt('')
    await loadTraces()
  }

  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-xs tracking-wide text-muted-foreground">A2A specification 1.0</p>
            <h1 className="text-lg font-medium">Relay desk</h1>
          </div>
          <Badge variant="outline">JSON-RPC · local mocks</Badge>
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4">
        <DiscoveryPanel cards={cards} error={cardError} onRefresh={() => void loadCards()} />
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Composer
            prompt={prompt}
            busy={busy}
            error={error}
            live={live}
            reply={reply}
            onPrompt={setPrompt}
            onReply={setReply}
            onSend={(text) => void send(text, false)}
            onFollowUp={() => void send(reply, true)}
            onClear={() => void clearDesk()}
          />
          <Timeline rows={timelineFromTraces(traces)} />
        </div>
        <Inspector entries={traces} selectedId={selectedId} onSelect={setSelectedId} />
      </main>
      <DeskFooter />
    </div>
  )
}
