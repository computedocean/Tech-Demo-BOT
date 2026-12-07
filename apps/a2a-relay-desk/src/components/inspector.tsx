import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { TraceEntry } from '@/lib/protocol'

export function Inspector({
  entries,
  selectedId,
  onSelect,
}: {
  entries: TraceEntry[]
  selectedId: string
  onSelect: (id: string) => void
}) {
  const selected = entries.find((entry) => entry.id === selectedId) ?? entries[entries.length - 1]
  return (
    <Card data-testid="inspector">
      <CardHeader>
        <CardTitle>Message inspector</CardTitle>
        <CardDescription>
          Every JSON-RPC request, SSE event, and response on this desk. Wire methods are SendMessage and
          SendStreamingMessage. The v0.3 names message/send and message/stream are aliases only and are not sent.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 lg:grid-cols-[minmax(0,18rem)_1fr]">
        <div className="h-52 overflow-auto rounded-lg border">
          {entries.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">Messages appear here.</p>
          ) : (
            <ul className="flex flex-col">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    data-testid="trace-row"
                    data-hop={entry.hop}
                    data-kind={entry.kind}
                    data-method={entry.method}
                    className={`w-full border-b px-3 py-2 text-left text-xs hover:bg-muted ${selected?.id === entry.id ? 'bg-muted' : ''}`}
                    onClick={() => onSelect(entry.id)}
                  >
                    <span className="font-mono">{entry.method}</span>
                    <span className="text-muted-foreground"> · {entry.kind} · {entry.hop}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="h-52 overflow-auto rounded-lg bg-muted">
          <pre data-testid="trace-payload" className="p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-all">
            {selected ? JSON.stringify(selected.payload, null, 2) : 'Select a message to read the payload.'}
          </pre>
        </div>
      </CardContent>
    </Card>
  )
}
