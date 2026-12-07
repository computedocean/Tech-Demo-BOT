import type {
  AttributeRow,
  Attributes,
  CompiledSchema,
  EditableExample,
  EditableExtraction,
  EditableSchema,
  ExampleData,
} from './types.ts'

export type SchemaIssue = {
  level: 'error' | 'warning'
  path: string
  message: string
}

export function attributeRowsFrom(attributes: Attributes | null): AttributeRow[] {
  if (!attributes) return []
  return Object.entries(attributes).map(([key, value]) => ({
    key,
    value: Array.isArray(value) ? value.join('|') : value,
  }))
}

export function attributesFromRows(rows: AttributeRow[]): Attributes | null {
  const attributes: Attributes = {}
  let count = 0
  for (const row of rows) {
    const key = row.key.trim()
    if (!key) continue
    count += 1
    if (row.value.includes('|')) {
      attributes[key] = row.value
        .split('|')
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
    } else {
      attributes[key] = row.value
    }
  }
  return count === 0 ? null : attributes
}

export function editableFromExamples(
  prompt_description: string,
  examples: ExampleData[],
): EditableSchema {
  return {
    prompt_description,
    examples: examples.map((example) => ({
      text: example.text,
      extractions: example.extractions.map((extraction) => ({
        extraction_class: extraction.extraction_class,
        extraction_text: extraction.extraction_text,
        attributeRows: attributeRowsFrom(extraction.attributes),
      })),
    })),
  }
}

export function compileSchema(schema: EditableSchema): CompiledSchema {
  return {
    prompt_description: schema.prompt_description,
    examples: schema.examples.map((example) => ({
      text: example.text,
      extractions: example.extractions.map((extraction) => ({
        extraction_class: extraction.extraction_class,
        extraction_text: extraction.extraction_text,
        attributes: attributesFromRows(extraction.attributeRows),
      })),
    })),
  }
}

export function examplesMatch(left: ExampleData[], right: ExampleData[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function extractionIssues(extraction: EditableExtraction, path: string): SchemaIssue[] {
  const issues: SchemaIssue[] = []
  if (extraction.extraction_class.trim().length === 0) {
    issues.push({
      level: 'error',
      path: `${path}.extraction_class`,
      message: 'extraction_class is required.',
    })
  }
  if (extraction.extraction_text.trim().length === 0) {
    issues.push({
      level: 'error',
      path: `${path}.extraction_text`,
      message: 'extraction_text is required.',
    })
  }
  return issues
}

export function validateSchema(schema: EditableSchema): SchemaIssue[] {
  const issues: SchemaIssue[] = []
  if (schema.prompt_description.trim().length === 0) {
    issues.push({
      level: 'error',
      path: 'prompt_description',
      message: 'A prompt_description is required.',
    })
  }
  if (schema.examples.length === 0) {
    issues.push({
      level: 'error',
      path: 'examples',
      message: 'At least one example is required.',
    })
  }

  schema.examples.forEach((example, exampleIndex) => {
    const examplePath = `examples[${exampleIndex}]`
    if (example.extractions.length === 0) {
      issues.push({
        level: 'error',
        path: examplePath,
        message: 'Each example needs at least one extraction.',
      })
    }
    example.extractions.forEach((extraction, extractionIndex) => {
      const path = `${examplePath}.extractions[${extractionIndex}]`
      issues.push(...extractionIssues(extraction, path))
      const needle = extraction.extraction_text
      if (needle.trim().length > 0 && !example.text.includes(needle)) {
        issues.push({
          level: 'warning',
          path: `${path}.extraction_text`,
          message: `extraction_text “${needle}” is not a verbatim substring of this example’s text.`,
        })
      }
    })
  })

  return issues
}

export function blankExtraction(): EditableExtraction {
  return { extraction_class: '', extraction_text: '', attributeRows: [] }
}

export function blankExample(): EditableExample {
  return { text: '', extractions: [blankExtraction()] }
}
