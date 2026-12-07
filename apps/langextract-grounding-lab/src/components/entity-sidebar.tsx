import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { colorForClass, isHighlightable } from '@/domain/highlight.ts'
import type { AnnotatedDocument, Attributes, CharInterval } from '@/domain/types.ts'

export function EntitySidebar({
  document,
  classFilter,
  selected,
  onFilter,
  onSelect,
}: {
  document: AnnotatedDocument | null
  classFilter: string
  selected: number | null
  onFilter: (value: string) => void
  onSelect: (index: number) => void
}) {
  const extractions = document?.extractions ?? []
  const classes = [...new Set(extractions.map((extraction) => extraction.extraction_class))].sort()
  const rows = extractions
    .map((extraction, index) => ({ extraction, index }))
    .filter(({ extraction }) => classFilter === 'all' || extraction.extraction_class === classFilter)

  return (
    <aside data-testid="entity-list" className="flex min-h-0 flex-col gap-2 overflow-auto border-l bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">Entities</h2>
        <span className="text-xs text-muted-foreground">{extractions.length}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button type="button" size="xs" variant={classFilter === 'all' ? 'default' : 'outline'} onClick={() => onFilter('all')}>
          All
        </Button>
        {classes.map((name) => {
          const color = colorForClass(name, classes)
          return (
            <Button key={name} type="button" size="xs" variant={classFilter === name ? 'default' : 'outline'} onClick={() => onFilter(name)}>
              <span className="size-2 rounded-full" style={{ backgroundColor: color.ring }} />
              {name}
            </Button>
          )
        })}
      </div>
      <ul className="grid gap-1.5">
        {rows.map(({ extraction, index }) => {
          const highlightable = isHighlightable(extraction)
          const color = colorForClass(extraction.extraction_class, classes)
          return (
            <li key={index}>
              <button
                type="button"
                data-testid="entity-row"
                data-highlightable={highlightable ? 'true' : 'false'}
                data-class={extraction.extraction_class}
                className="grid w-full gap-1 rounded-lg border px-2 py-1.5 text-left text-xs"
                style={{
                  outline: selected === index ? `2px solid ${color.ring}` : undefined,
                  background: highlightable ? color.bg : 'transparent',
                  color: highlightable ? color.ink : undefined,
                }}
                onClick={() => onSelect(index)}
              >
                <span className="flex items-center justify-between gap-2">
                  <Badge variant="outline">{extraction.extraction_class}</Badge>
                  <span className="font-mono text-[10px]">{highlightable ? extraction.alignment_status : 'ungrounded'}</span>
                </span>
                <span className="font-medium">{extraction.extraction_text}</span>
                <IntervalLine interval={extraction.char_interval} />
                <AttributeLine attributes={extraction.attributes} />
              </button>
            </li>
          )
        })}
      </ul>
    </aside>
  )
}

function IntervalLine({ interval }: { interval: CharInterval | null }) {
  if (!interval || interval.start_pos === null || interval.end_pos === null) {
    return <span className="font-mono text-[10px] opacity-70">char_interval null</span>
  }
  return (
    <span className="font-mono text-[10px]">
      [{interval.start_pos}, {interval.end_pos})
    </span>
  )
}

function AttributeLine({ attributes }: { attributes: Attributes | null }) {
  if (!attributes) return <span className="opacity-70">attributes null</span>
  const text = Object.entries(attributes)
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`)
    .join(' · ')
  return <span>{text}</span>
}
