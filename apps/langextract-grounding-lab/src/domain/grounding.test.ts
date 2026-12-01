import { describe, expect, test } from 'bun:test'
import { alignOffline } from './align.ts'
import { documentsToJsonl } from './export.ts'
import { isHighlightable, sourceSegments } from './highlight.ts'
import { normalizeAnnotatedDocument } from './normalize.ts'
import { createRunGate, resolveOffline, runLab } from './run.ts'
import { SAMPLES } from './samples.ts'
import { compileSchema, editableFromExamples, examplesMatch, validateSchema } from './schema.ts'
import type { AnnotatedDocument, ExampleData } from './types.ts'

const peopleExamples: ExampleData[] = [
  {
    text: 'Ada met Bo on Monday.',
    extractions: [
      { extraction_class: 'person', extraction_text: 'Ada', attributes: { role: 'sender' } },
      { extraction_class: 'date', extraction_text: 'Monday', attributes: null },
    ],
  },
]

describe('offline fixtures and character spans', () => {
  test('every bundled sample grounds exact slices and keeps ungrounded rows unhighlightable', () => {
    const ungrounded = SAMPLES.flatMap((sample) =>
      sample.fixture.extractions.filter((extraction) => extraction.char_interval === null),
    )
    expect(ungrounded.length).toBeGreaterThan(0)

    for (const sample of SAMPLES) {
      expect(sample.fixture.text).toBe(sample.text)
      expect(sample.fixture.document_id).toBe(sample.id)
      for (const extraction of sample.fixture.extractions) {
        if (!isHighlightable(extraction)) {
          expect(extraction.char_interval).toBeNull()
          expect(extraction.alignment_status).toBeNull()
          expect(sample.text.includes(extraction.extraction_text)).toBe(false)
          continue
        }
        const interval = extraction.char_interval!
        const slice = sample.text.slice(interval.start_pos!, interval.end_pos!)
        expect(slice).toBe(extraction.extraction_text)
        expect(extraction.alignment_status).toBe('match_exact')
      }
      const rebuilt = sourceSegments(sample.text, sample.fixture.extractions)
        .map((segment) => segment.text)
        .join('')
      expect(rebuilt).toBe(sample.text)
    }
  })
})

describe('schema validation and custom-text fallback', () => {
  test('requires a prompt, an example, and non-empty class and text', () => {
    const empty = validateSchema({ prompt_description: '   ', examples: [] })
    expect(empty.some((issue) => issue.level === 'error' && issue.path === 'prompt_description')).toBe(true)
    expect(empty.some((issue) => issue.level === 'error' && issue.path === 'examples')).toBe(true)

    const blankFields = validateSchema({
      prompt_description: 'Extract people.',
      examples: [
        {
          text: 'Ada left.',
          extractions: [{ extraction_class: '  ', extraction_text: '', attributeRows: [] }],
        },
      ],
    })
    expect(blankFields.some((issue) => issue.message.includes('extraction_class'))).toBe(true)
    expect(blankFields.some((issue) => issue.message.includes('extraction_text'))).toBe(true)
  })

  test('warns when an example literal is not verbatim', () => {
    const issues = validateSchema({
      prompt_description: 'Extract people.',
      examples: [
        {
          text: 'Ada left the dock.',
          extractions: [{ extraction_class: 'person', extraction_text: 'Bob', attributeRows: [] }],
        },
      ],
    })
    expect(issues.some((issue) => issue.level === 'warning')).toBe(true)
    expect(issues.some((issue) => issue.level === 'error')).toBe(false)
  })

  test('starter examples are verbatim and do not warn', () => {
    for (const sample of SAMPLES) {
      const issues = validateSchema(editableFromExamples(sample.prompt_description, sample.examples))
      expect(issues).toEqual([])
      const compiled = compileSchema(editableFromExamples(sample.prompt_description, sample.examples))
      expect(examplesMatch(compiled.examples, sample.examples)).toBe(true)
    }
  })

  test('verbatim hits are match_exact and misses stay null without a live call', async () => {
    const found = alignOffline('Ada shipped the crate.', peopleExamples, 'custom-offline')
    const ada = found.extractions.find((extraction) => extraction.extraction_text === 'Ada')
    const monday = found.extractions.find((extraction) => extraction.extraction_text === 'Monday')
    expect(ada?.alignment_status).toBe('match_exact')
    expect(ada?.char_interval).toEqual({ start_pos: 0, end_pos: 3 })
    expect(found.text.slice(ada!.char_interval!.start_pos!, ada!.char_interval!.end_pos!)).toBe('Ada')
    expect(ada?.attributes).toEqual({ role: 'sender' })
    expect(monday?.char_interval).toBeNull()
    expect(monday?.alignment_status).toBeNull()
    expect(isHighlightable(monday!)).toBe(false)

    const missed = alignOffline('No names in this note.', peopleExamples, 'custom-offline')
    expect(missed.extractions.every((extraction) => extraction.char_interval === null)).toBe(true)
    expect(missed.extractions.every((extraction) => extraction.alignment_status === null)).toBe(true)

    const repeated = alignOffline('Ada met Ada.', peopleExamples, 'custom-offline')
    const hits = repeated.extractions.filter((extraction) => extraction.extraction_text === 'Ada')
    expect(hits.map((extraction) => extraction.char_interval)).toEqual([
      { start_pos: 0, end_pos: 3 },
      { start_pos: 8, end_pos: 11 },
    ])

    let calls = 0
    const result = await runLab({
      text: 'Ada shipped the crate.',
      schema: editableFromExamples('Extract people and dates.', peopleExamples),
      sample: null,
      preferLive: false,
      postLive: async () => {
        calls += 1
        throw new Error('network')
      },
    })
    expect(calls).toBe(0)
    expect(result.liveAttempted).toBe(false)
    expect(result.path).toBe('fallback')
    expect(result.document?.extractions.find((extraction) => extraction.extraction_text === 'Ada')?.alignment_status).toBe(
      'match_exact',
    )
  })

  test('unchanged sample text uses the fixture', () => {
    const sample = SAMPLES[0]!
    const schema = editableFromExamples(sample.prompt_description, sample.examples)
    expect(resolveOffline(sample.text, schema, sample).path).toBe('fixture')
    expect(resolveOffline(`${sample.text}\n`, schema, sample).path).toBe('fallback')
  })
})

describe('JSONL export', () => {
  test('writes documented fields, one document per line, and omits token_interval', () => {
    const document: AnnotatedDocument = {
      document_id: 'docA',
      text: 'Patient line.\nNext line.',
      extractions: [
        {
          extraction_class: 'symptom',
          extraction_text: 'headache',
          char_interval: { start_pos: 0, end_pos: 8 },
          alignment_status: 'match_fuzzy',
          extraction_index: 1,
          group_index: 0,
          description: null,
          attributes: { severity: 'mild', aliases: ['ache'] },
        },
        {
          extraction_class: 'note',
          extraction_text: 'missing',
          char_interval: null,
          alignment_status: null,
          extraction_index: 2,
          group_index: null,
          description: null,
          attributes: null,
        },
      ],
    }
    const second: AnnotatedDocument = {
      document_id: 'docB',
      text: 'Second',
      extractions: [],
    }
    const jsonl = documentsToJsonl([document, second])
    expect(jsonl.endsWith('\n')).toBe(true)
    const lines = jsonl.slice(0, -1).split('\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]?.includes('\n')).toBe(false)
    expect(jsonl.includes('token_interval')).toBe(false)

    const parsed = JSON.parse(lines[0]!) as Record<string, unknown>
    expect(Object.keys(parsed)).toEqual(['extractions', 'text', 'document_id'])
    expect(parsed.text).toBe('Patient line.\nNext line.')
    const extractions = parsed.extractions as Record<string, unknown>[]
    expect(Object.keys(extractions[0]!)).toEqual([
      'extraction_class',
      'extraction_text',
      'char_interval',
      'alignment_status',
      'extraction_index',
      'group_index',
      'description',
      'attributes',
    ])
    expect(extractions[0]?.char_interval).toEqual({ start_pos: 0, end_pos: 8 })
    expect(extractions[0]?.alignment_status).toBe('match_fuzzy')
    expect(extractions[0]?.attributes).toEqual({ severity: 'mild', aliases: ['ache'] })
    expect(extractions[1]?.char_interval).toBeNull()
    expect(extractions[1]?.alignment_status).toBeNull()
    expect(extractions[1]?.attributes).toBeNull()
    expect(extractions[1]?.description).toBeNull()

    const fixtureLine = documentsToJsonl([SAMPLES[1]!.fixture])
    expect(fixtureLine.slice(0, -1).includes('\n')).toBe(false)
    const fixture = JSON.parse(fixtureLine) as AnnotatedDocument
    for (const extraction of fixture.extractions) {
      const interval = extraction.char_interval
      if (!interval || interval.start_pos === null || interval.end_pos === null) continue
      expect(fixture.text.slice(interval.start_pos, interval.end_pos)).toBe(extraction.extraction_text)
    }
  })
})

describe('live run ordering', () => {
  test('a newer run invalidates an older in-flight result', () => {
    const gate = createRunGate()
    const first = gate.start()
    const second = gate.start()
    expect(first()).toBe(false)
    expect(second()).toBe(true)
    gate.cancel()
    expect(second()).toBe(false)
  })
})

describe('live document normalization', () => {
  test('drops token_interval and keeps official alignment strings', () => {
    const document = normalizeAnnotatedDocument({
      document_id: 'live-1',
      text: 'Ada',
      extractions: [
        {
          extraction_class: 'person',
          extraction_text: 'Ada',
          char_interval: { start_pos: 0, end_pos: 3 },
          alignment_status: 'match_exact',
          extraction_index: 1,
          group_index: 0,
          description: null,
          attributes: null,
          token_interval: { start_index: 0, end_index: 1 },
        },
      ],
    })
    expect(document?.extractions[0]?.char_interval).toEqual({ start_pos: 0, end_pos: 3 })
    expect(JSON.stringify(document)).not.toContain('token_interval')
    expect(isHighlightable(document!.extractions[0]!)).toBe(true)
  })
})
