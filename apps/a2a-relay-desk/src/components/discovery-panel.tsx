import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { AgentCard } from '@/lib/protocol'
import { RefreshCw } from 'lucide-react'

const ORDER = ['planner', 'researcher', 'writer'] as const

export function DiscoveryPanel({
  cards,
  error,
  onRefresh,
}: {
  cards: Record<string, AgentCard | undefined>
  error: string
  onRefresh: () => void
}) {
  return (
    <section data-testid="discovery" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium">Discovery</h2>
        <Button type="button" variant="outline" size="sm" onClick={onRefresh}>
          <RefreshCw data-icon="inline-start" />
          Refresh cards
        </Button>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid gap-3 md:grid-cols-3">
        {ORDER.map((id) => {
          const card = cards[id]
          return (
            <Card key={id} size="sm" data-testid={`agent-card-${id}`}>
              <CardHeader>
                <CardTitle>{card?.name ?? '…'}</CardTitle>
                <CardDescription>{card?.description ?? 'Fetching the Agent Card.'}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {card ? (
                  <>
                    <p className="text-xs text-muted-foreground">
                      version {card.version} · {card.supportedInterfaces[0]?.protocolBinding}{' '}
                      {card.supportedInterfaces[0]?.protocolVersion}
                    </p>
                    <p className="text-xs" data-testid={`endpoint-${id}`}>
                      <span className="text-muted-foreground">Endpoint </span>
                      <span className="font-mono break-all">{card.supportedInterfaces[0]?.url}</span>
                    </p>
                    <p className="text-xs" data-testid={`capabilities-${id}`}>
                      streaming {card.capabilities.streaming ? 'true' : 'false'}
                    </p>
                    {card.skills.map((skill) => (
                      <div key={skill.id} data-testid="skill" className="flex flex-col gap-1">
                        <p className="text-sm font-medium">
                          {skill.name}{' '}
                          <span className="font-mono text-xs font-normal text-muted-foreground">{skill.id}</span>
                        </p>
                        <p className="text-xs text-muted-foreground">{skill.description}</p>
                        <div className="flex flex-wrap gap-1">
                          {skill.tags.map((tag) => (
                            <Badge key={tag} variant="secondary">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                        {skill.examples?.[0] ? (
                          <p className="text-xs text-muted-foreground">Example: {skill.examples[0]}</p>
                        ) : null}
                      </div>
                    ))}
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">Waiting for /.well-known/agent-card.json</p>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </section>
  )
}
