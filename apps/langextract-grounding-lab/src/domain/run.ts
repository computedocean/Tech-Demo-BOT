import { alignOffline } from './align.ts'
import { compileSchema, examplesMatch, validateSchema, type SchemaIssue } from './schema.ts'
import type { Sample } from './samples.ts'
import type { AnnotatedDocument, EditableSchema } from './types.ts'
import { normalizeAnnotatedDocument } from './normalize.ts'

export type OfflinePath = 'fixture' | 'fallback'

export type OfflineResolution = {
  path: OfflinePath
  document: AnnotatedDocument
  notice: string
}

/** Invalidates an older in-flight run when a newer one starts or the user cancels. */
export function createRunGate() {
  let current = 0
  return {
    start(): () => boolean {
      current += 1
      const id = current
      return () => id === current
    },
    cancel(): void {
      current += 1
    },
  }
}

export type LivePoster = (payload: {
  text: string
  prompt_description: string
  examples: ReturnType<typeof compileSchema>['examples']
}) => Promise<{ ok: true; document: unknown } | { ok: false; error: string }>

export function resolveOffline(text: string, schema: EditableSchema, sample: Sample | null): OfflineResolution {
  const compiled = compileSchema(schema)
  const useFixture =
    sample !== null && text === sample.text && examplesMatch(compiled.examples, sample.examples)
  if (useFixture) {
    return {
      path: 'fixture',
      document: structuredClone(sample.fixture),
      notice: 'Bundled fixture. These character spans were prepared offline for this unchanged sample.',
    }
  }
  return {
    path: 'fallback',
    document: alignOffline(text, compiled.examples, 'custom-offline'),
      notice:
        'Local literal fallback. Example phrases found verbatim are match_exact. Missing phrases stay ungrounded. No network model was called.',
  }
}

export type LabRun = {
  issues: SchemaIssue[]
  blocked: boolean
  path: OfflinePath | 'live'
  document: AnnotatedDocument | null
  notice: string
  liveAttempted: boolean
}

export async function runLab(input: {
  text: string
  schema: EditableSchema
  sample: Sample | null
  preferLive: boolean
  postLive?: LivePoster
}): Promise<LabRun> {
  const issues = validateSchema(input.schema)
  const errors = issues.filter((issue) => issue.level === 'error')
  if (errors.length > 0) {
    return {
      issues,
      blocked: true,
      path: 'fallback',
      document: null,
      notice: 'Fix the schema errors before running extraction.',
      liveAttempted: false,
    }
  }

  const offline = resolveOffline(input.text, input.schema, input.sample)
  if (!input.preferLive) {
    return {
      issues,
      blocked: false,
      path: offline.path,
      document: offline.document,
      notice: offline.notice,
      liveAttempted: false,
    }
  }

  if (!input.postLive) {
    return {
      issues,
      blocked: false,
      path: offline.path,
      document: offline.document,
      notice: `${offline.notice} Live extraction is off.`,
      liveAttempted: false,
    }
  }

  const compiled = compileSchema(input.schema)
  let response: Awaited<ReturnType<LivePoster>>
  try {
    response = await input.postLive({
      text: input.text,
      prompt_description: compiled.prompt_description,
      examples: compiled.examples,
    })
  } catch {
    return {
      issues,
      blocked: false,
      path: offline.path,
      document: offline.document,
      notice: `Live extraction failed. ${offline.notice}`,
      liveAttempted: true,
    }
  }

  if (!response.ok) {
    return {
      issues,
      blocked: false,
      path: offline.path,
      document: offline.document,
      notice: `${response.error} ${offline.notice}`,
      liveAttempted: true,
    }
  }

  const document = normalizeAnnotatedDocument(response.document)
  if (!document) {
    return {
      issues,
      blocked: false,
      path: offline.path,
      document: offline.document,
      notice: `The live response was not an annotated document. ${offline.notice}`,
      liveAttempted: true,
    }
  }

  return {
    issues,
    blocked: false,
    path: 'live',
    document,
    notice: 'Live extraction returned an annotated document from the server sidecar.',
    liveAttempted: true,
  }
}
