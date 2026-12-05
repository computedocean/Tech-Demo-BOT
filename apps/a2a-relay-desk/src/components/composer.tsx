import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PRESETS } from '@/lib/presets'
import type { LiveTurn } from '@/lib/protocol'

export function Composer({
  prompt,
  busy,
  error,
  live,
  reply,
  onPrompt,
  onReply,
  onSend,
  onFollowUp,
  onClear,
}: {
  prompt: string
  busy: boolean
  error: string
  live: LiveTurn | null
  reply: string
  onPrompt: (value: string) => void
  onReply: (value: string) => void
  onSend: (text: string) => void
  onFollowUp: () => void
  onClear: () => void
}) {
  const waiting = live?.state === 'TASK_STATE_INPUT_REQUIRED'
  return (
    <Card data-testid="composer" className="h-full">
      <CardHeader>
        <CardTitle>Task composer</CardTitle>
        <CardDescription>Sends the planner a SendStreamingMessage. Presets are deterministic.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <Button
              key={preset.id}
              type="button"
              variant="outline"
              size="sm"
              data-testid={`preset-${preset.id}`}
              disabled={busy}
              onClick={() => onSend(preset.text)}
            >
              {preset.label}
            </Button>
          ))}
        </div>
        <Textarea
          data-testid="prompt"
          value={prompt}
          aria-label="Task for the planner"
          placeholder="Ask the planner for a watch briefing."
          className="min-h-20"
          onChange={(event) => onPrompt(event.target.value)}
        />
        <div className="flex gap-2">
          <Button type="button" data-testid="send" disabled={busy || prompt.trim().length === 0} onClick={() => onSend(prompt)}>
            Send to planner
          </Button>
          <Button type="button" variant="ghost" data-testid="clear" disabled={busy} onClick={onClear}>
            Clear desk
          </Button>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {live?.briefing ? (
          <div data-testid="briefing" className="rounded-lg bg-muted px-3 py-2 text-sm">
            {live.briefing}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">The planner artifact appears here when the task completes.</p>
        )}
        {waiting ? (
          <div data-testid="follow-up" className="flex flex-col gap-2 rounded-lg border p-3">
            <p className="text-sm">{live.question}</p>
            <p className="font-mono text-[11px] text-muted-foreground break-all">
              taskId {live.taskId}
              <br />
              contextId {live.contextId}
            </p>
            <Input
              data-testid="follow-up-input"
              aria-label="Follow-up for the planner"
              value={reply}
              placeholder="Dock crew"
              onChange={(event) => onReply(event.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onReply('Dock crew')}>
                Use “Dock crew”
              </Button>
              <Button type="button" size="sm" data-testid="follow-up-send" disabled={busy || reply.trim().length === 0} onClick={onFollowUp}>
                Send follow-up
              </Button>
            </div>
            <Badge variant="outline">Same taskId and contextId</Badge>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
