import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Switch } from '@/components/ui/switch.tsx'
import { DeskFooter } from '@/components/desk-footer.tsx'
import { FileTree } from '@/components/file-tree.tsx'
import { downloadText } from '@/lib/download.ts'
import { formatCount } from '@/lib/format.ts'
import { precomputedView } from '@/lib/precomputed.ts'
import { readDataTransfer, readFileList } from '@/lib/read-drop.ts'
import { mergeStaged, stagedSignature } from '@/lib/staged.ts'
import { buildFileTree } from '@/lib/tree.ts'
import type { PackStyle, PackView, StagedFile, TokenSavings } from '@/lib/types.ts'

const STYLES: { id: PackStyle; label: string }[] = [
  { id: 'xml', label: 'XML' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'plain', label: 'Plain' },
]

function isSavings(value: unknown): value is TokenSavings {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (
    typeof record.uncompressedTokens === 'number' &&
    typeof record.compressedTokens === 'number' &&
    typeof record.savedTokens === 'number'
  )
}

function isPackView(value: unknown): value is Omit<PackView, 'origin' | 'source' | 'include' | 'ignore' | 'compressRequested'> {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (
    typeof record.output === 'string' &&
    typeof record.filename === 'string' &&
    typeof record.totalTokens === 'number' &&
    typeof record.totalFiles === 'number' &&
    typeof record.totalCharacters === 'number' &&
    typeof record.fileTokenCounts === 'object' &&
    record.fileTokenCounts !== null &&
    (record.style === 'xml' || record.style === 'markdown' || record.style === 'plain')
  )
}

export function PackDesk() {
  const [view, setView] = useState<PackView>(precomputedView)
  const [source, setSource] = useState<'sample' | 'drop'>('sample')
  const [style, setStyle] = useState<PackStyle>('xml')
  const [compress, setCompress] = useState(false)
  const [include, setInclude] = useState('')
  const [ignore, setIgnore] = useState('')
  const [staged, setStaged] = useState<StagedFile[]>([])
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const tree = useMemo(() => buildFileTree(view.fileTokenCounts), [view.fileTokenCounts])
  const controlsDiffer =
    source !== view.source ||
    style !== view.style ||
    include.trim() !== view.include ||
    ignore.trim() !== view.ignore ||
    compress !== view.compressRequested ||
    (source === 'drop' && stagedSignature(staged) !== view.stagedSignature)

  function showSample() {
    setSource('sample')
    setStaged([])
    setStyle('xml')
    setCompress(false)
    setInclude('')
    setIgnore('')
    setError(null)
    setView(precomputedView)
  }

  async function addFiles(files: StagedFile[]) {
    if (files.length === 0) return
    setSource('drop')
    setStaged((current) => mergeStaged(current, files))
    setError(null)
  }

  async function pack() {
    setBusy(true)
    setError(null)
    const packedFiles = staged
    const packedSignature = source === 'drop' ? stagedSignature(packedFiles) : ''
    try {
      const response = await fetch('/api/pack', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          source,
          style,
          compress,
          include,
          ignore,
          files: source === 'drop' ? packedFiles : undefined,
        }),
      })
      const body: unknown = await response.json()
      if (!response.ok || !isPackView(body)) {
        const message =
          body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
            ? body.error
            : 'The local pack failed.'
        setError(message)
        return
      }
      const record = body as PackView
      setView({
        ...record,
        origin: 'live',
        source,
        include: include.trim(),
        ignore: ignore.trim(),
        compressRequested: compress,
        savings: isSavings(record.savings) ? record.savings : null,
        compressError: typeof record.compressError === 'string' ? record.compressError : null,
        compressApplied: record.compressApplied === true,
        skippedFiles: Array.isArray(record.skippedFiles) ? record.skippedFiles : [],
        suspiciousFiles: Array.isArray(record.suspiciousFiles) ? record.suspiciousFiles : [],
        fileCharCounts: record.fileCharCounts ?? {},
        stagedSignature: packedSignature,
      })
    } catch {
      setError('The local pack endpoint could not be reached.')
    } finally {
      setBusy(false)
    }
  }

  const resultLabel =
    view.origin === 'precomputed'
      ? 'Precomputed sample · XML · uncompressed'
      : `Live local pack · ${view.style} · ${view.compressApplied ? 'compressed' : 'uncompressed'}`

  return (
    <div data-testid="pack-desk" className="mx-auto flex min-h-svh w-full max-w-[1440px] flex-col gap-4 px-4 py-4 sm:px-6 lg:h-svh">
      <header className="flex shrink-0 flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">Local pack desk</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Pack desk</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Load the bundled Pebble Board sample or drop files from this machine. Packing stays on the local Repomix package.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" data-testid="mode-badge">
            Offline / local
          </Badge>
          <Button data-testid="download-button" onClick={() => downloadText(view.filename, view.output)}>
            <Download />
            {view.filename}
          </Button>
        </div>
      </header>

      <section className="grid shrink-0 gap-3 sm:grid-cols-3">
        <Metric label="Files" value={formatCount(view.totalFiles)} testId="file-total" />
        <Metric label="Characters" value={formatCount(view.totalCharacters)} testId="character-total" />
        <Metric label="Tokens" value={formatCount(view.totalTokens)} testId="token-total" emphasis />
      </section>

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[300px_minmax(0,0.92fr)_minmax(0,1.15fr)]">
        <Card className="min-h-0" size="sm">
          <CardHeader>
            <CardTitle>Source and controls</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 overflow-auto">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                data-testid="source-sample"
                variant={source === 'sample' ? 'default' : 'outline'}
                onClick={showSample}
              >
                Bundled sample
              </Button>
              <Button
                type="button"
                data-testid="source-drop"
                variant={source === 'drop' ? 'default' : 'outline'}
                onClick={() => setSource('drop')}
              >
                Dropped files
              </Button>
            </div>

            <div
              data-testid="drop-zone"
              data-dragging={dragging ? 'true' : 'false'}
              className="rounded-lg border border-dashed border-border bg-muted/40 px-3 py-3 text-sm"
              onDragEnter={(event) => {
                event.preventDefault()
                setDragging(true)
              }}
              onDragOver={(event) => {
                event.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault()
                setDragging(false)
                void readDataTransfer(event.dataTransfer).then(addFiles).catch(() => {
                  setError('Could not read the dropped files.')
                })
              }}
            >
              <p className="text-muted-foreground">Drop files or a folder here.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <label className="inline-flex">
                  <input
                    data-testid="file-input"
                    className="sr-only"
                    type="file"
                    multiple
                    onChange={(event) => {
                      const list = event.target.files
                      if (!list) return
                      void readFileList(list).then(addFiles)
                      event.target.value = ''
                    }}
                  />
                  <span className="inline-flex h-7 cursor-pointer items-center rounded-md border border-border bg-background px-2.5 text-xs font-medium">
                    Choose files
                  </span>
                </label>
                <label className="inline-flex">
                  <input
                    data-testid="folder-input"
                    className="sr-only"
                    type="file"
                    multiple
                    onChange={(event) => {
                      const list = event.target.files
                      if (!list) return
                      void readFileList(list).then(addFiles)
                      event.target.value = ''
                    }}
                    ref={(node) => {
                      node?.setAttribute('webkitdirectory', '')
                    }}
                  />
                  <span className="inline-flex h-7 cursor-pointer items-center rounded-md border border-border bg-background px-2.5 text-xs font-medium">
                    Choose folder
                  </span>
                </label>
              </div>
              {staged.length > 0 ? (
                <ul data-testid="staged-files" className="mt-3 max-h-28 space-y-1 overflow-auto font-mono text-xs">
                  {staged.map((file) => (
                    <li key={file.path} className="flex items-center justify-between gap-2">
                      <span className="truncate">{file.path}</span>
                      <button
                        type="button"
                        className="shrink-0 text-muted-foreground underline-offset-2 hover:underline"
                        data-testid="remove-staged"
                        onClick={() => setStaged((current) => current.filter((item) => item.path !== file.path))}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">No dropped files yet.</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Output style</Label>
              <div className="grid grid-cols-3 gap-1">
                {STYLES.map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    size="sm"
                    variant={style === item.id ? 'default' : 'outline'}
                    data-testid={`style-${item.id}`}
                    aria-pressed={style === item.id}
                    onClick={() => setStyle(item.id)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex items-start justify-between gap-3">
              <div>
                <Label htmlFor="compress-toggle">Compress</Label>
                <p data-testid="compress-note" className="mt-1 text-xs leading-5 text-muted-foreground">
                  Compress is Repomix’s experimental Tree-sitter extraction. Token savings compare the uncompressed and compressed totalTokens.
                </p>
              </div>
              <Switch
                id="compress-toggle"
                data-testid="compress-toggle"
                checked={compress}
                onCheckedChange={setCompress}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="include-input">Include globs</Label>
              <Input
                id="include-input"
                data-testid="include-input"
                value={include}
                placeholder="src/**/*.ts,*.md"
                onChange={(event) => setInclude(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ignore-input">Ignore globs</Label>
              <Input
                id="ignore-input"
                data-testid="ignore-input"
                value={ignore}
                placeholder="**/*.css"
                onChange={(event) => setIgnore(event.target.value)}
              />
            </div>

            <Button
              type="button"
              data-testid="pack-button"
              disabled={busy || (source === 'drop' && staged.length === 0)}
              onClick={() => void pack()}
            >
              {busy ? 'Packing…' : source === 'drop' ? 'Pack dropped files' : 'Pack sample'}
            </Button>
            {controlsDiffer ? (
              <p data-testid="pending-controls" className="text-xs text-muted-foreground">
                Pack to apply these controls. The preview still shows the last result.
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card className="min-h-0 lg:overflow-hidden" size="sm">
          <CardHeader>
            <CardTitle>File tree</CardTitle>
            <p data-testid="result-label" className="text-xs text-muted-foreground">
              {resultLabel}
            </p>
          </CardHeader>
          <CardContent className="min-h-0 overflow-auto">
            <FileTree nodes={tree} />
          </CardContent>
        </Card>

        <Card className="min-h-0 lg:overflow-hidden" size="sm">
          <CardHeader>
            <CardTitle>Packed preview</CardTitle>
            <p className="text-xs text-muted-foreground">{view.filename}</p>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-col gap-3 overflow-hidden">
            {view.savings ? (
              <p data-testid="savings" className="rounded-lg bg-muted px-3 py-2 text-sm">
                {savingsText(view.savings)}
              </p>
            ) : null}
            {view.compressError ? (
              <p data-testid="compress-error" role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {view.compressError}
              </p>
            ) : null}
            {error ? (
              <p data-testid="pack-error" role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            {view.suspiciousFiles.length > 0 ? (
              <ul data-testid="suspicious-files" className="text-xs text-destructive">
                {view.suspiciousFiles.map((file) => (
                  <li key={file.path}>
                    {file.path}: {file.messages.join(' ')}
                  </li>
                ))}
              </ul>
            ) : null}
            {view.skippedFiles.length > 0 ? (
              <ul data-testid="skipped-files" className="text-xs text-muted-foreground">
                {view.skippedFiles.map((file) => (
                  <li key={`${file.path}-${file.reason}`}>
                    Skipped {file.path} ({file.reason})
                  </li>
                ))}
              </ul>
            ) : null}
            <pre
              data-testid="packed-preview"
              className="min-h-48 flex-1 overflow-auto rounded-lg bg-muted/50 p-3 font-mono text-[12px] leading-5 whitespace-pre-wrap break-words"
            >
              {view.output}
            </pre>
          </CardContent>
        </Card>
      </div>
      <DeskFooter />
    </div>
  )
}

function savingsText(savings: TokenSavings): string {
  const plain = formatCount(savings.uncompressedTokens)
  const packed = formatCount(savings.compressedTokens)
  if (savings.savedTokens > 0) {
    return `Token savings ${formatCount(savings.savedTokens)} (uncompressed ${plain}, compressed ${packed}).`
  }
  if (savings.savedTokens < 0) {
    return `Compressed total is ${formatCount(-savings.savedTokens)} tokens higher (uncompressed ${plain}, compressed ${packed}).`
  }
  return `Compressed and uncompressed totals match (${plain} tokens).`
}

function Metric({
  label,
  value,
  testId,
  emphasis = false,
}: {
  label: string
  value: string
  testId: string
  emphasis?: boolean
}) {
  return (
    <div className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
      <p className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">{label}</p>
      <p data-testid={testId} className={emphasis ? 'mt-1 text-2xl font-semibold text-primary tabular-nums' : 'mt-1 text-2xl font-semibold tabular-nums'}>
        {value}
      </p>
    </div>
  )
}
