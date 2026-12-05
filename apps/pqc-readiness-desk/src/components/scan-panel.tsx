import { useState } from "react"
import { Button } from "@/components/ui/button.tsx"
import { Checkbox } from "@/components/ui/checkbox.tsx"
import { Label } from "@/components/ui/label.tsx"
import { Textarea } from "@/components/ui/textarea.tsx"
import { buildDeskAsset } from "@/domain/cbom.ts"
import type { DeskAsset, HandshakeFacts } from "@/domain/types.ts"

type ScanPanelProps = {
  onResult: (assets: DeskAsset[]) => void
}

export function ScanPanel({ onResult }: ScanPanelProps) {
  const [hostsText, setHostsText] = useState("")
  const [authorized, setAuthorized] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: { preventDefault(): void }) {
    event.preventDefault()
    const hosts = hostsText
      .split(/[\s,]+/)
      .map((host) => host.trim())
      .filter(Boolean)
    if (!authorized) {
      setError("Authorization is required before any live probe.")
      return
    }
    setPending(true)
    setError(null)
    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ authorized, hosts }),
      })
      const payload = (await response.json()) as
        | { ok: false; error: string }
        | { ok: true; facts: HandshakeFacts[] }
      if (!payload.ok) {
        setError(payload.error)
        return
      }
      onResult(payload.facts.map((facts) => buildDeskAsset(facts)))
    } catch {
      setError("The local probe server did not respond.")
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" data-testid="scan-panel">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium">Live scan</h2>
        <p className="text-xs text-muted-foreground">Opt-in · port 443 · at most 10 hosts</p>
      </div>
      <Label htmlFor="hosts">Hostnames you own or are authorized to probe</Label>
      <Textarea
        id="hosts"
        value={hostsText}
        onChange={(event) => setHostsText(event.target.value)}
        placeholder={"one hostname per line"}
        spellCheck={false}
        className="min-h-20 font-mono text-xs"
      />
      <label className="flex items-start gap-2 text-sm">
        <Checkbox
          checked={authorized}
          onCheckedChange={(checked) => setAuthorized(checked === true)}
          aria-label="I am authorized to probe these hosts"
          data-testid="authorize"
        />
        <span>I am authorized to probe these hosts</span>
      </label>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Passive TLS handshake only. No port sweeps, no extra ports, no subdomain enumeration, no SSH, no HTTP
        crawling, and no exploit checks. Certificates are inspected, not trusted.
      </p>
      <Button type="submit" disabled={!authorized || hostsText.trim().length === 0 || pending}>
        {pending ? "Probing…" : "Probe port 443"}
      </Button>
      {error ? (
        <p className="text-sm text-destructive" data-testid="scan-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  )
}
