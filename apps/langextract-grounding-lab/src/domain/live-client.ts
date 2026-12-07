import type { LivePoster } from './run.ts'

/** Same-origin call. Invoked only after the user opts into live extraction. */
export const postLiveExtract: LivePoster = async (payload) => {
  try {
    const response = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const body: unknown = await response.json()
    if (!body || typeof body !== 'object') {
      return { ok: false, error: 'The server returned an unreadable live response.' }
    }
    const record = body as Record<string, unknown>
    if (record.ok === true && record.document) return { ok: true, document: record.document }
    const error = typeof record.error === 'string' ? record.error : 'Live extraction is unavailable.'
    return { ok: false, error }
  } catch {
    return { ok: false, error: 'The dev server did not answer. Staying on the offline result.' }
  }
}
