import { ALIGNMENT_STATUSES, type AlignmentStatus, type AnnotatedDocument, type Attributes, type CharInterval, type Extraction } from './types.ts'

export function normalizeAnnotatedDocument(value: unknown): AnnotatedDocument | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (typeof record.text !== 'string') return null
  const document_id = typeof record.document_id === 'string' && record.document_id.length > 0 ? record.document_id : 'live-document'
  const rawExtractions = record.extractions
  if (rawExtractions == null) {
    return { document_id, text: record.text, extractions: [] }
  }
  if (!Array.isArray(rawExtractions)) return null
  const extractions: Extraction[] = []
  for (const item of rawExtractions) {
    const extraction = normalizeExtraction(item)
    if (!extraction) return null
    extractions.push(extraction)
  }
  return { document_id, text: record.text, extractions }
}

function normalizeExtraction(value: unknown): Extraction | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (typeof record.extraction_class !== 'string' || typeof record.extraction_text !== 'string') return null
  return {
    extraction_class: record.extraction_class,
    extraction_text: record.extraction_text,
    char_interval: normalizeInterval(record.char_interval),
    alignment_status: normalizeAlignment(record.alignment_status),
    extraction_index: typeof record.extraction_index === 'number' ? record.extraction_index : null,
    group_index: typeof record.group_index === 'number' ? record.group_index : null,
    description: typeof record.description === 'string' ? record.description : null,
    attributes: normalizeAttributes(record.attributes),
  }
}

function normalizeInterval(value: unknown): CharInterval | null {
  if (value == null) return null
  if (typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const start_pos = record.start_pos == null ? null : record.start_pos
  const end_pos = record.end_pos == null ? null : record.end_pos
  if (start_pos !== null && typeof start_pos !== 'number') return null
  if (end_pos !== null && typeof end_pos !== 'number') return null
  if (start_pos === null || end_pos === null) return null
  return { start_pos, end_pos }
}

function normalizeAlignment(value: unknown): AlignmentStatus | null {
  if (typeof value !== 'string') return null
  return (ALIGNMENT_STATUSES as readonly string[]).includes(value) ? (value as AlignmentStatus) : null
}

function normalizeAttributes(value: unknown): Attributes | null {
  if (value == null) return null
  if (typeof value !== 'object' || Array.isArray(value)) return null
  const attributes: Attributes = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw === 'string') attributes[key] = raw
    else if (Array.isArray(raw) && raw.every((item) => typeof item === 'string')) attributes[key] = raw
  }
  return attributes
}
