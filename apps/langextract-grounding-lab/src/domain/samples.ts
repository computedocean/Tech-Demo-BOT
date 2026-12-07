import type { AnnotatedDocument, CharInterval, ExampleData, Extraction } from './types.ts'

export type SampleKind = 'meeting' | 'job' | 'clinical'

export type Sample = {
  id: string
  label: string
  kind: SampleKind
  disclaimer: string | null
  text: string
  prompt_description: string
  examples: ExampleData[]
  fixture: AnnotatedDocument
}

const MEETING_TEXT = [
  'Harbor Ops standup, 4 March 2026.',
  '',
  'Priya Shah said the dock sensor firmware slips to 18 March.',
  'Jonah Adeyemi will send the vendor quote by Friday.',
  'Open item: confirm the barge window with Northwind Logistics.',
].join('\n')

const JOB_TEXT = [
  'Northwind Logistics is hiring a Harbor Operations Coordinator in Duluth.',
  'The role reports to Mara Ellison and starts on 2 June 2026.',
  'Candidates should mention tide-window scheduling in the application note.',
].join('\n')

const CLINICAL_TEXT = [
  'FICTIONAL CLINICAL-STYLE NOTE. Not a real patient. Not for clinical use.',
  '',
  'Chart label FC-2041. Invented patient Rowan Hale reports a mild headache since Monday.',
  'The made-up chart lists Harborol 5 mg once daily.',
  'This note describes no real person.',
].join('\n')

function located(text: string, needle: string): CharInterval {
  const start_pos = text.indexOf(needle)
  if (start_pos < 0) throw new Error(`Fixture needle is missing from the sample: ${needle}`)
  return { start_pos, end_pos: start_pos + needle.length }
}

function grounded(
  text: string,
  extraction_class: string,
  extraction_text: string,
  attributes: Extraction['attributes'] = null,
): Extraction {
  return {
    extraction_class,
    extraction_text,
    char_interval: located(text, extraction_text),
    alignment_status: 'match_exact',
    extraction_index: null,
    group_index: 0,
    description: null,
    attributes,
  }
}

function ungrounded(extraction_class: string, extraction_text: string): Extraction {
  return {
    extraction_class,
    extraction_text,
    char_interval: null,
    alignment_status: null,
    extraction_index: null,
    group_index: 0,
    description: null,
    attributes: null,
  }
}

function finish(document_id: string, text: string, extractions: Extraction[]): AnnotatedDocument {
  return {
    document_id,
    text,
    extractions: extractions.map((extraction, index) => ({
      ...extraction,
      extraction_index: index + 1,
    })),
  }
}

const meetingExamples: ExampleData[] = [
  {
    text: 'On 12 January, Lina Ortega asked Bright Pier Co. to file the ice report.',
    extractions: [
      { extraction_class: 'date', extraction_text: '12 January', attributes: null },
      { extraction_class: 'person', extraction_text: 'Lina Ortega', attributes: { role: 'requester' } },
      { extraction_class: 'organization', extraction_text: 'Bright Pier Co.', attributes: null },
      { extraction_class: 'action_item', extraction_text: 'file the ice report', attributes: null },
    ],
  },
]

const jobExamples: ExampleData[] = [
  {
    text: 'Cedar Gauge is hiring a Night Dispatcher in Toledo. The role reports to Idris Cole and starts on 9 April 2026. Mention radio protocol in the note.',
    extractions: [
      { extraction_class: 'organization', extraction_text: 'Cedar Gauge', attributes: null },
      { extraction_class: 'role', extraction_text: 'Night Dispatcher', attributes: null },
      { extraction_class: 'location', extraction_text: 'Toledo', attributes: null },
      { extraction_class: 'person', extraction_text: 'Idris Cole', attributes: { role: 'manager' } },
      { extraction_class: 'date', extraction_text: '9 April 2026', attributes: null },
      { extraction_class: 'skill', extraction_text: 'radio protocol', attributes: null },
    ],
  },
]

const clinicalExamples: ExampleData[] = [
  {
    text: 'Invented patient Sable Quinn reports a dry cough. The made-up chart lists Nimbusol 10 mg at bedtime.',
    extractions: [
      { extraction_class: 'patient', extraction_text: 'Sable Quinn', attributes: null },
      { extraction_class: 'symptom', extraction_text: 'dry cough', attributes: { onset: 'unspecified' } },
      {
        extraction_class: 'medication',
        extraction_text: 'Nimbusol 10 mg',
        attributes: { schedule: 'at bedtime' },
      },
    ],
  },
]

export const SAMPLES: Sample[] = [
  {
    id: 'meeting-notes',
    label: 'Meeting notes',
    kind: 'meeting',
    disclaimer: null,
    text: MEETING_TEXT,
    prompt_description:
      'Extract people, organizations, dates, and action items in order of appearance. Use the exact source wording. Do not paraphrase or overlap spans.',
    examples: meetingExamples,
    fixture: finish('meeting-notes', MEETING_TEXT, [
      grounded(MEETING_TEXT, 'date', '4 March 2026'),
      grounded(MEETING_TEXT, 'person', 'Priya Shah', { role: 'speaker' }),
      grounded(MEETING_TEXT, 'date', '18 March'),
      grounded(MEETING_TEXT, 'person', 'Jonah Adeyemi', { role: 'owner' }),
      grounded(MEETING_TEXT, 'action_item', 'send the vendor quote'),
      grounded(MEETING_TEXT, 'action_item', 'confirm the barge window'),
      grounded(MEETING_TEXT, 'organization', 'Northwind Logistics'),
      ungrounded('action_item', 'reschedule the crane'),
    ]),
  },
  {
    id: 'job-post',
    label: 'Job post',
    kind: 'job',
    disclaimer: null,
    text: JOB_TEXT,
    prompt_description:
      'Extract the hiring organization, role title, location, manager, start date, and required skill. Use exact wording from the text.',
    examples: jobExamples,
    fixture: finish('job-post', JOB_TEXT, [
      grounded(JOB_TEXT, 'organization', 'Northwind Logistics'),
      grounded(JOB_TEXT, 'role', 'Harbor Operations Coordinator'),
      grounded(JOB_TEXT, 'location', 'Duluth'),
      grounded(JOB_TEXT, 'person', 'Mara Ellison', { role: 'manager' }),
      grounded(JOB_TEXT, 'date', '2 June 2026'),
      grounded(JOB_TEXT, 'skill', 'tide-window scheduling'),
    ]),
  },
  {
    id: 'clinical-note',
    label: 'Fictional clinical note',
    kind: 'clinical',
    disclaimer: 'Fictional clinical-style note. Not a real patient. Not for clinical use.',
    text: CLINICAL_TEXT,
    prompt_description:
      'Extract the invented patient name, symptoms, and medications as they appear. Use exact wording. This schema is for a fictional note and is not for clinical use.',
    examples: clinicalExamples,
    fixture: finish('clinical-note', CLINICAL_TEXT, [
      grounded(CLINICAL_TEXT, 'patient', 'Rowan Hale', { chart: 'FC-2041' }),
      grounded(CLINICAL_TEXT, 'symptom', 'mild headache', { onset: 'Monday', severity: 'mild' }),
      grounded(CLINICAL_TEXT, 'medication', 'Harborol 5 mg', { schedule: 'once daily' }),
      ungrounded('symptom', 'severe migraine'),
    ]),
  },
]

export function sampleById(id: string): Sample | undefined {
  return SAMPLES.find((sample) => sample.id === id)
}

function assertFixtures() {
  for (const sample of SAMPLES) {
    if (sample.fixture.text !== sample.text) throw new Error(`Fixture text drifted for ${sample.id}`)
    for (const extraction of sample.fixture.extractions) {
      const interval = extraction.char_interval
      if (!interval || interval.start_pos === null || interval.end_pos === null) {
        if (sample.text.includes(extraction.extraction_text)) {
          throw new Error(`Ungrounded row unexpectedly occurs in ${sample.id}: ${extraction.extraction_text}`)
        }
        continue
      }
      const slice = sample.text.slice(interval.start_pos, interval.end_pos)
      if (slice !== extraction.extraction_text) {
        throw new Error(`Span mismatch in ${sample.id}: ${slice} !== ${extraction.extraction_text}`)
      }
    }
    for (const example of sample.examples) {
      for (const extraction of example.extractions) {
        if (!example.text.includes(extraction.extraction_text)) {
          throw new Error(`Example literal is not verbatim in ${sample.id}: ${extraction.extraction_text}`)
        }
      }
    }
  }
}

assertFixtures()
