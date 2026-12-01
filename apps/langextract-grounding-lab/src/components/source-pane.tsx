import { useEffect } from 'react'
import { Textarea } from '@/components/ui/textarea.tsx'
import { colorForClass, isHighlightable, sourceSegments } from '@/domain/highlight.ts'
import type { AnnotatedDocument } from '@/domain/types.ts'

export function SourcePane({
  text,
  disclaimer,
  annotated,
  classFilter,
  selected,
  onText,
  onSelect,
}: {
  text: string
  disclaimer: string | null
  annotated: AnnotatedDocument | null
  classFilter: string
  selected: number | null
  onText: (text: string) => void
  onSelect: (index: number) => void
}) {
  const extractions = annotated?.extractions ?? []
  const classes = uniqueClasses(extractions)
  const visible = new Set<number>()
  extractions.forEach((extraction, index) => {
    if (classFilter === 'all' || extraction.extraction_class === classFilter) visible.add(index)
  })
  const segments = annotated ? sourceSegments(annotated.text, extractions, visible) : []

  useEffect(() => {
    if (selected == null || !annotated) return
    const extraction = annotated.extractions[selected]
    if (!extraction || !isHighlightable(extraction)) return
    window.document.getElementById(`span-for-${selected}`)?.scrollIntoView({ block: 'nearest' })
  }, [selected, annotated])

  return (
    <section className="flex min-h-0 flex-col gap-2 p-3">
      <div className="grid gap-1">
        <label htmlFor="source-text" className="text-sm font-medium">
          Source text
        </label>
        <Textarea
          id="source-text"
          data-testid="source-text"
          value={text}
          rows={4}
          className="min-h-24 font-mono text-xs"
          onChange={(event) => onText(event.target.value)}
        />
      </div>
      <h2 className="text-sm font-medium">Grounded source</h2>
      {disclaimer && (
        <p data-testid="clinical-banner" className="rounded-md border border-amber-700/40 bg-amber-50 px-2 py-1.5 text-xs text-amber-950">
          {disclaimer}
        </p>
      )}
      <article
        data-testid="grounded-source"
        className="lab-source min-h-0 flex-1 overflow-auto rounded-lg border px-4 py-3 text-[15px] leading-7 whitespace-pre-wrap"
      >
        {annotated
          ? segments.map((segment, index) => {
              if (segment.extractionIndexes.length === 0) {
                return <span key={`${segment.start}-${index}`}>{segment.text}</span>
              }
              const primary = extractions[segment.extractionIndexes[0]!]!
              const color = colorForClass(primary.extraction_class, classes)
              const active = selected != null && segment.extractionIndexes.includes(selected)
              const id = segment.extractionIndexes.includes(selected ?? -1)
                ? `span-for-${selected}`
                : `span-for-${segment.extractionIndexes[0]}`
              return (
                <mark
                  key={`${segment.start}-${index}`}
                  id={id}
                  data-testid="span"
                  data-start={segment.start}
                  data-end={segment.end}
                  data-class={primary.extraction_class}
                  className="lab-span cursor-pointer"
                  style={{
                    backgroundColor: color.bg,
                    color: color.ink,
                    outline: active ? `2px solid ${color.ring}` : 'none',
                  }}
                  onClick={() => onSelect(segment.extractionIndexes[0]!)}
                >
                  {segment.text}
                </mark>
              )
            })
          : text}
      </article>
    </section>
  )
}

function uniqueClasses(extractions: AnnotatedDocument['extractions']): string[] {
  return [...new Set(extractions.map((extraction) => extraction.extraction_class))].sort()
}
