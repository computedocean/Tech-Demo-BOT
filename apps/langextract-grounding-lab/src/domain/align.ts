import type { AnnotatedDocument, ExampleData, Extraction } from './types.ts'

type Needle = {
  extraction_class: string
  extraction_text: string
  attributes: Extraction['attributes']
}

/**
 * Deterministic offline aligner.
 * Searches the source for each example extraction_text (the class-consistent
 * literal from the examples). Every verbatim hit is match_exact. A literal
 * that does not occur is emitted once with char_interval null. No network.
 */
export function alignOffline(text: string, examples: readonly ExampleData[], documentId: string): AnnotatedDocument {
  const needles: Needle[] = []
  const seen = new Set<string>()
  for (const example of examples) {
    for (const extraction of example.extractions) {
      const extraction_class = extraction.extraction_class.trim()
      const extraction_text = extraction.extraction_text
      if (!extraction_class || extraction_text.trim().length === 0) continue
      const key = `${extraction_class}\u0000${extraction_text}\u0000${JSON.stringify(extraction.attributes)}`
      if (seen.has(key)) continue
      seen.add(key)
      needles.push({
        extraction_class,
        extraction_text,
        attributes: extraction.attributes,
      })
    }
  }

  const grounded: Extraction[] = []
  const missed: Extraction[] = []

  for (const needle of needles) {
    const spans = findSpans(text, needle.extraction_text)
    if (spans.length === 0) {
      missed.push(extractionFrom(needle, null))
      continue
    }
    for (const span of spans) {
      grounded.push(extractionFrom(needle, span))
    }
  }

  grounded.sort((left, right) => {
    const start = (left.char_interval?.start_pos ?? 0) - (right.char_interval?.start_pos ?? 0)
    if (start !== 0) return start
    return left.extraction_class.localeCompare(right.extraction_class)
  })

  const extractions = [...grounded, ...missed].map((extraction, index) => ({
    ...extraction,
    extraction_index: index + 1,
    group_index: 0,
  }))

  return {
    document_id: documentId,
    text,
    extractions,
  }
}

function extractionFrom(
  needle: Needle,
  span: { start_pos: number; end_pos: number } | null,
): Extraction {
  if (!span) {
    return {
      extraction_class: needle.extraction_class,
      extraction_text: needle.extraction_text,
      char_interval: null,
      alignment_status: null,
      extraction_index: null,
      group_index: null,
      description: null,
      attributes: needle.attributes,
    }
  }
  return {
    extraction_class: needle.extraction_class,
    extraction_text: needle.extraction_text,
    char_interval: { start_pos: span.start_pos, end_pos: span.end_pos },
    alignment_status: 'match_exact',
    extraction_index: null,
    group_index: null,
    description: null,
    attributes: needle.attributes,
  }
}

function findSpans(text: string, needle: string): { start_pos: number; end_pos: number }[] {
  if (needle.length === 0) return []
  const spans: { start_pos: number; end_pos: number }[] = []
  let from = 0
  while (spans.length < 50) {
    const start = text.indexOf(needle, from)
    if (start < 0) break
    const end = start + needle.length
    spans.push({ start_pos: start, end_pos: end })
    from = end
  }
  return spans
}
