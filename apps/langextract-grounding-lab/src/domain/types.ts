/** Documented LangExtract shapes. Field names follow langextract.core.data. */

export const ALIGNMENT_STATUSES = [
  'match_exact',
  'match_greater',
  'match_lesser',
  'match_fuzzy',
] as const

export type AlignmentStatus = (typeof ALIGNMENT_STATUSES)[number]

/** Inclusive start_pos, exclusive end_pos. Null positions are not highlightable. */
export type CharInterval = {
  start_pos: number | null
  end_pos: number | null
}

export type Attributes = Record<string, string | string[]>

export type Extraction = {
  extraction_class: string
  extraction_text: string
  char_interval: CharInterval | null
  alignment_status: AlignmentStatus | null
  extraction_index: number | null
  group_index: number | null
  description: string | null
  attributes: Attributes | null
}

export type AnnotatedDocument = {
  document_id: string
  text: string
  extractions: Extraction[]
}

export type ExampleExtraction = {
  extraction_class: string
  extraction_text: string
  attributes: Attributes | null
}

/** lx.data.ExampleData */
export type ExampleData = {
  text: string
  extractions: ExampleExtraction[]
}

export type AttributeRow = {
  key: string
  value: string
}

export type EditableExtraction = {
  extraction_class: string
  extraction_text: string
  attributeRows: AttributeRow[]
}

export type EditableExample = {
  text: string
  extractions: EditableExtraction[]
}

export type EditableSchema = {
  prompt_description: string
  examples: EditableExample[]
}

export type CompiledSchema = {
  prompt_description: string
  examples: ExampleData[]
}
