import type { Extraction } from './types.ts'

export type ClassColor = {
  bg: string
  ink: string
  ring: string
}

const CLASS_COLORS: ClassColor[] = [
  { bg: '#f4e4c4', ink: '#5a3e12', ring: '#a9782a' },
  { bg: '#d7e7de', ink: '#1c4636', ring: '#2f7a5a' },
  { bg: '#eadff0', ink: '#4c2f60', ring: '#7a4e96' },
  { bg: '#f6ddd6', ink: '#6a3124', ring: '#b15a45' },
  { bg: '#dbe4f0', ink: '#243654', ring: '#4d6794' },
  { bg: '#e4e6d2', ink: '#3d4322', ring: '#6d7438' },
]

export function isHighlightable(extraction: Extraction): boolean {
  const interval = extraction.char_interval
  if (!interval) return false
  return typeof interval.start_pos === 'number' && typeof interval.end_pos === 'number' && interval.end_pos > interval.start_pos
}

export function colorForClass(name: string, classes: readonly string[]): ClassColor {
  const index = Math.max(0, classes.indexOf(name))
  return CLASS_COLORS[index % CLASS_COLORS.length]!
}

export type SourceSegment = {
  text: string
  start: number
  end: number
  extractionIndexes: number[]
}

export function sourceSegments(
  text: string,
  extractions: readonly Extraction[],
  visibleIndexes?: ReadonlySet<number>,
): SourceSegment[] {
  type Event = { pos: number; index: number; delta: -1 | 1 }
  const events: Event[] = []
  extractions.forEach((extraction, index) => {
    if (visibleIndexes && !visibleIndexes.has(index)) return
    if (!isHighlightable(extraction)) return
    const start = extraction.char_interval!.start_pos as number
    const end = extraction.char_interval!.end_pos as number
    if (start < 0 || end > text.length || start >= end) return
    events.push({ pos: start, index, delta: 1 })
    events.push({ pos: end, index, delta: -1 })
  })
  events.sort((left, right) => left.pos - right.pos || left.delta - right.delta)

  const segments: SourceSegment[] = []
  const active = new Set<number>()
  let cursor = 0

  const push = (end: number) => {
    if (end <= cursor) return
    segments.push({
      text: text.slice(cursor, end),
      start: cursor,
      end,
      extractionIndexes: [...active].sort((left, right) => left - right),
    })
    cursor = end
  }

  for (const event of events) {
    push(event.pos)
    if (event.delta === 1) active.add(event.index)
    else active.delete(event.index)
  }
  push(text.length)
  return segments
}
