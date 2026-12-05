import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { STATE_LABELS } from '@/lib/presets'
import type { TimelineRow } from '@/lib/protocol'

const NAMES: Record<string, string> = {
  planner: 'Planner',
  researcher: 'Researcher',
  writer: 'Writer',
}

function variantFor(state: string): 'default' | 'secondary' | 'outline' | 'destructive' {
  if (state === 'TASK_STATE_COMPLETED') return 'default'
  if (state === 'TASK_STATE_INPUT_REQUIRED' || state === 'TASK_STATE_FAILED') return 'destructive'
  if (state === 'TASK_STATE_WORKING') return 'outline'
  return 'secondary'
}

export function Timeline({ rows }: { rows: TimelineRow[] }) {
  return (
    <Card data-testid="timeline" className="h-full">
      <CardHeader>
        <CardTitle>Task states</CardTitle>
        <CardDescription>Official TASK_STATE values from each agent, in arrival order.</CardDescription>
      </CardHeader>
      <CardContent>
        <div>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tasks yet. Send a preset to the planner.</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {rows.map((row) => (
                <li
                  key={row.id}
                  data-testid="timeline-row"
                  data-agent={row.agentId}
                  data-state={row.state}
                  className="grid grid-cols-[7.5rem_1fr] gap-2 border-b pb-2 text-sm last:border-b-0"
                >
                  <div>
                    <p className="font-medium">{NAMES[row.agentId] ?? row.agentId}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">{row.timestamp.slice(11, 23)}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={variantFor(row.state)}>{STATE_LABELS[row.state] ?? row.state}</Badge>
                      <span className="font-mono text-[11px]">{row.state}</span>
                    </div>
                    {row.detail ? <p className="text-xs text-muted-foreground">{row.detail}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
