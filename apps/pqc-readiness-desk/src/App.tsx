import { useMemo, useState } from "react"
import sampleImport from "../fixtures/partial-cbom.json" with { type: "json" }
import { DeskFooter } from "@/components/desk-footer.tsx"
import { ScanPanel } from "@/components/scan-panel.tsx"
import { Badge } from "@/components/ui/badge.tsx"
import { Button } from "@/components/ui/button.tsx"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card.tsx"
import { exportCbom, importCbom, ratingLabel } from "@/domain/cbom.ts"
import { exampleAssets } from "@/domain/example.ts"
import type { DeskAsset, UiRating } from "@/domain/types.ts"
import { cn } from "@/lib/utils.ts"

const RATING_CLASS: Record<UiRating, string> = {
  "quantum-vulnerable": "bg-red-50 text-red-950 ring-1 ring-red-200",
  "hybrid-ready": "bg-amber-50 text-amber-950 ring-1 ring-amber-200",
  "pq-safe": "bg-emerald-50 text-emerald-950 ring-1 ring-emerald-200",
  unknown: "bg-stone-200 text-stone-800 ring-1 ring-stone-300",
  "no-tls": "bg-stone-50 text-stone-600 ring-1 ring-stone-200",
}

function countRating(assets: DeskAsset[], rating: UiRating) {
  return assets.filter((asset) => asset.rating === rating).length
}

function downloadCbom(document: unknown) {
  const blob = new Blob([JSON.stringify(document, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const link = window.document.createElement("a")
  link.href = url
  link.download = "crypto-bom.json"
  link.click()
  URL.revokeObjectURL(url)
}

export default function App() {
  const starting = exampleAssets()
  const [assets, setAssets] = useState(starting)
  const [origin, setOrigin] = useState<"example" | "live" | "import">("example")
  const [selectedKey, setSelectedKey] = useState(
    () => starting.find((asset) => asset.host === "unread.example.test")?.key ?? starting[0]!.key,
  )
  const [exportNote, setExportNote] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const cbom = useMemo(() => exportCbom(assets), [assets])
  const selected = assets.find((asset) => asset.key === selectedKey) ?? assets[0]

  function show(next: DeskAsset[], nextOrigin: "example" | "live" | "import") {
    setAssets(next)
    setOrigin(nextOrigin)
    setSelectedKey(next[0]?.key ?? "")
    setExportNote(null)
    setImportError(null)
  }

  function onImportText(text: string) {
    try {
      const parsed = JSON.parse(text) as unknown
      const result = importCbom(parsed)
      if (result.assets.length === 0) {
        setImportError(result.warnings[0] ?? "That CBOM has no assets.")
        return
      }
      show(result.assets, "import")
      if (result.warnings.length > 0) setImportError(result.warnings.join(" "))
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Could not import that file.")
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">TLS desk</p>
          <h1 className="text-2xl font-medium tracking-tight">PQC readiness desk</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Rate a TLS handshake as quantum-vulnerable, hybrid-ready, or PQ-safe. A hybrid key exchange with a
            classical certificate is hybrid-ready here, not PQ-safe.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              downloadCbom(cbom)
              setExportNote("Exported crypto-bom.json")
            }}
          >
            Export crypto-bom.json
          </Button>
          <label className="inline-flex">
            <input
              data-testid="import-file"
              className="sr-only"
              type="file"
              accept="application/json,.json"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) return
                void file.text().then(onImportText)
                event.target.value = ""
              }}
            />
            <span className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-border bg-background px-2.5 text-sm font-medium">
              Import CBOM
            </span>
          </label>
          <Button type="button" variant="ghost" onClick={() => onImportText(JSON.stringify(sampleImport))}>
            Load sample import
          </Button>
          {origin !== "example" ? (
            <Button type="button" variant="secondary" onClick={() => show(exampleAssets(), "example")}>
              Show example data
            </Button>
          ) : null}
        </div>
      </header>

      {origin === "example" ? (
        <p
          data-testid="example-banner"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
        >
          Example data — not a live scan.
        </p>
      ) : (
        <p
          data-testid={origin === "live" ? "live-banner" : "import-banner"}
          className="rounded-lg border bg-card px-3 py-2 text-sm"
        >
          {origin === "live" ? "Live scan — passive TLS 443 only." : "Imported CBOM — not a live scan."}
        </p>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {(
          [
            ["quantum-vulnerable", "Quantum-vulnerable"],
            ["hybrid-ready", "Hybrid-ready"],
            ["pq-safe", "PQ-safe"],
            ["unknown", "Unknown"],
          ] as const
        ).map(([rating, label]) => (
          <Card key={rating} size="sm">
            <CardHeader>
              <CardTitle className="text-xs font-normal text-muted-foreground">{label}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-mono text-2xl tabular-nums" data-testid={`count-${rating}`}>
                {countRating(assets, rating)}
              </p>
            </CardContent>
          </Card>
        ))}
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-xs font-normal text-muted-foreground">Desk score</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="font-mono text-2xl tabular-nums" data-testid="health-score">
              {cbom.scoring.health_score}
            </p>
            <p className="text-xs" data-testid="health-grade">
              {cbom.scoring.grade}
            </p>
          </CardContent>
        </Card>
      </section>
      <p className="text-xs leading-relaxed text-muted-foreground">
        This health score is this desk’s summary of TLS 1.3 coverage, valid certificates, and confirmed hybrid key
        exchange. It is not official AC-Scanner output. Priority uses +70 when the key exchange is not hybrid or
        ML-KEM, +30 when the signature is not post-quantum, and a CRITICAL override for TLS 1.2 and below.
      </p>

      <div className="grid items-start gap-4">
        <Card className="overflow-visible">
          <CardHeader>
            <CardTitle>Assets</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">Host</th>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">Rating</th>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">Priority</th>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">Protocol</th>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">Group</th>
                  <th className="pb-2 font-medium whitespace-nowrap">Certificate</th>
                </tr>
              </thead>
              <tbody>
                {assets.map((asset) => {
                  const active = asset.key === selected?.key
                  return (
                    <tr key={asset.key} className={cn("border-t", active && "bg-muted/60")}>
                      <td className="py-2 pr-4 whitespace-nowrap">
                        <button
                          type="button"
                          className="font-mono text-xs whitespace-nowrap"
                          data-testid={`asset-${asset.host}`}
                          data-rating={asset.rating}
                          aria-pressed={active}
                          onClick={() => setSelectedKey(asset.key)}
                        >
                          {asset.host}:{asset.port}
                        </button>
                      </td>
                      <td className="py-2 pr-4 whitespace-nowrap">
                        <Badge className={RATING_CLASS[asset.rating]}>{ratingLabel(asset.rating)}</Badge>
                      </td>
                      <td className="py-2 pr-4 font-mono text-xs whitespace-nowrap">{asset.priority}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{asset.protocolLabel}</td>
                      <td className="py-2 pr-4 font-mono text-xs whitespace-nowrap">{asset.groupLabel}</td>
                      <td className="py-2 font-mono text-xs whitespace-nowrap">{asset.signatureLabel}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>

      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {selected ? (
          <Card data-testid="detail">
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm">{selected.host}</span>
                <Badge className={RATING_CLASS[selected.rating]}>{ratingLabel(selected.rating)}</Badge>
                <Badge variant="outline">{selected.priority}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-xs text-muted-foreground">{selected.sourceNote}</p>
              <div>
                <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Reasons</h3>
                <ul className="list-disc space-y-1 pl-4" data-testid="reasons">
                  {selected.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Next steps</h3>
                <ol className="list-decimal space-y-1 pl-4" data-testid="next-steps">
                  {selected.nextSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
              <div className="space-y-1 font-mono text-xs" data-testid="score-lines">
                {selected.scoreLines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {selected.protocolLabel} · {selected.cipherLabel} · {selected.certLabel} · score {selected.priorityScore}{" "}
                · {selected.timeline} · {selected.effort}
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent>No assets in this CBOM.</CardContent>
          </Card>
        )}

        <Card>
          <CardContent>
            <ScanPanel
              onResult={(next) => {
                show(
                  next.map((asset, index) => ({ ...asset, key: `${asset.host}:${asset.port}:${index}` })),
                  "live",
                )
              }}
            />
          </CardContent>
        </Card>
      </div>

      {exportNote ? (
        <p data-testid="export-status" className="text-sm">
          {exportNote}
        </p>
      ) : null}
      {importError ? (
        <p data-testid="import-error" className="text-sm text-destructive" role="alert">
          {importError}
        </p>
      ) : null}
      <DeskFooter />
    </main>
  )
}
