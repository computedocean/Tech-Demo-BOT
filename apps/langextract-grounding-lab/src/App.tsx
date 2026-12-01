import { useMemo, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { EntitySidebar } from '@/components/entity-sidebar.tsx'
import { LabFooter } from '@/components/lab-footer.tsx'
import { PathBadge, SchemaPanel } from '@/components/schema-panel.tsx'
import { SourcePane } from '@/components/source-pane.tsx'
import { documentsToJsonl } from '@/domain/export.ts'
import { postLiveExtract } from '@/domain/live-client.ts'
import { createRunGate, resolveOffline, runLab } from '@/domain/run.ts'
import { SAMPLES, type Sample } from '@/domain/samples.ts'
import { editableFromExamples, validateSchema } from '@/domain/schema.ts'
import type { AnnotatedDocument, EditableSchema } from '@/domain/types.ts'

const initial = SAMPLES[0]!

export default function App() {
  const [sampleId, setSampleId] = useState(initial.id)
  const [text, setText] = useState(initial.text)
  const [schema, setSchema] = useState<EditableSchema>(editableFromExamples(initial.prompt_description, initial.examples))
  const [liveEnabled, setLiveEnabled] = useState(false)
  const [classFilter, setClassFilter] = useState('all')
  const [selected, setSelected] = useState<number | null>(0)
  const [liveState, setLiveState] = useState<{
    signature: string
    document: AnnotatedDocument | null
    notice: string
  } | null>(null)
  const runGate = useRef(createRunGate())

  const sample = SAMPLES.find((item) => item.id === sampleId) ?? null
  const issues = useMemo(() => validateSchema(schema), [schema])
  const errors = issues.filter((issue) => issue.level === 'error')
  const signature = `${sampleId}\u0000${text}\u0000${JSON.stringify(schema)}`
  const offline = useMemo(() => resolveOffline(text, schema, sample), [text, schema, sample])
  const live = liveState && liveState.signature === signature ? liveState : null
  const document = errors.length > 0 ? null : (live?.document ?? offline.document)
  const path = live?.document ? 'live' : offline.path
  const notice =
    errors.length > 0
      ? 'Fix the schema errors before running extraction.'
      : (live?.notice ?? offline.notice)

  function selectSample(next: Sample) {
    runGate.current.cancel()
    setSampleId(next.id)
    setText(next.text)
    setSchema(editableFromExamples(next.prompt_description, next.examples))
    setClassFilter('all')
    setSelected(0)
    setLiveState(null)
    setLiveEnabled(false)
  }

  async function run() {
    const stillCurrent = runGate.current.start()
    const result = await runLab({
      text,
      schema,
      sample,
      preferLive: liveEnabled,
      postLive: liveEnabled ? postLiveExtract : undefined,
    })
    if (!stillCurrent()) return
    if (!liveEnabled || !result.liveAttempted) {
      setLiveState(null)
      setSelected(0)
      return
    }
    setLiveState({
      signature,
      document: result.path === 'live' ? result.document : null,
      notice: result.notice,
    })
    setSelected(0)
  }

  function download() {
    if (!document) return
    const jsonl = documentsToJsonl([document])
    const blob = new Blob([jsonl], { type: 'application/jsonl' })
    const url = URL.createObjectURL(blob)
    const link = window.document.createElement('a')
    link.href = url
    link.download = `${document.document_id || 'extraction'}.jsonl`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f3f0e8] text-foreground xl:h-screen xl:overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-background px-4 py-2">
        <div className="mr-auto">
          <p className="text-[11px] tracking-wide text-muted-foreground uppercase">Independent grounding desk</p>
          <h1 className="text-base font-medium">Grounding lab</h1>
        </div>
        <Badge data-testid="mode-badge">Offline / Mock</Badge>
        <PathBadge path={path} />
        <Button type="button" variant="outline" data-testid="export-jsonl" disabled={!document} onClick={download}>
          Export JSONL
        </Button>
      </header>
      <p data-testid="run-notice" className="shrink-0 border-b bg-background px-4 py-1.5 text-xs text-muted-foreground">
        {notice}
      </p>
      <main className="grid min-h-0 flex-1 xl:grid-cols-[340px_minmax(0,1fr)_300px]">
        <SchemaPanel
          sampleId={sampleId}
          schema={schema}
          issues={issues}
          liveEnabled={liveEnabled}
          onSelectSample={selectSample}
          onChange={setSchema}
          onLiveEnabled={(enabled) => {
            if (!enabled) runGate.current.cancel()
            setLiveEnabled(enabled)
          }}
          onRun={() => {
            void run()
          }}
        />
        <SourcePane
          text={text}
          disclaimer={sample?.disclaimer ?? null}
          annotated={document}
          classFilter={classFilter}
          selected={selected}
          onText={setText}
          onSelect={setSelected}
        />
        <EntitySidebar
          document={document}
          classFilter={classFilter}
          selected={selected}
          onFilter={setClassFilter}
          onSelect={setSelected}
        />
      </main>
      <LabFooter />
    </div>
  )
}
