import { ALIGNMENT_STATUSES, type AnnotatedDocument, type Extraction } from './types.ts'

/**
 * Mirrors langextract.data_lib.annotated_document_to_dict / lx.io.save_annotated_documents.
 * dataclasses.asdict field order is extractions, text, then document_id is assigned.
 * Private _token_interval is omitted. Nulls are kept.
 */
export function annotatedDocumentToDict(document: AnnotatedDocument): {
  extractions: ReturnType<typeof extractionToDict>[]
  text: string
  document_id: string
} {
  return {
    extractions: document.extractions.map(extractionToDict),
    text: document.text,
    document_id: document.document_id,
  }
}

export function extractionToDict(extraction: Extraction) {
  return {
    extraction_class: extraction.extraction_class,
    extraction_text: extraction.extraction_text,
    char_interval: extraction.char_interval
      ? {
          start_pos: extraction.char_interval.start_pos,
          end_pos: extraction.char_interval.end_pos,
        }
      : null,
    alignment_status: extraction.alignment_status,
    extraction_index: extraction.extraction_index,
    group_index: extraction.group_index,
    description: extraction.description,
    attributes: extraction.attributes,
  }
}

export function documentsToJsonl(documents: readonly AnnotatedDocument[]): string {
  const lines = documents
    .filter((document) => document.document_id.length > 0)
    .map((document) => JSON.stringify(annotatedDocumentToDict(document)))
  if (lines.length === 0) return ''
  return `${lines.join('\n')}\n`
}

export function jsonlHasTokenInterval(jsonl: string): boolean {
  return jsonl.includes('token_interval')
}

export function isOfficialAlignment(value: string): boolean {
  return (ALIGNMENT_STATUSES as readonly string[]).includes(value)
}
