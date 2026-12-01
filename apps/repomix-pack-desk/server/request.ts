import { MAX_GLOB_LENGTH } from './paths.ts'
import { packDropped, packSample } from './pack.ts'
import { DropRejected } from './sanitize.ts'
import { PACK_STYLES, type DroppedFile, type PackControls, type PackPayload, type PackStyle } from './types.ts'

export type RequestResult = {
  status: number
  json: PackPayload | { ok: false; error: string }
}

function isStyle(value: unknown): value is PackStyle {
  return typeof value === 'string' && PACK_STYLES.includes(value as PackStyle)
}

function readControls(body: Record<string, unknown>): PackControls {
  if (!isStyle(body.style)) {
    throw new DropRejected('Style must be xml, markdown, or plain.')
  }
  if (typeof body.compress !== 'boolean') {
    throw new DropRejected('Compress must be true or false.')
  }
  const include = typeof body.include === 'string' ? body.include : ''
  const ignore = typeof body.ignore === 'string' ? body.ignore : ''
  if (include.length > MAX_GLOB_LENGTH || ignore.length > MAX_GLOB_LENGTH) {
    throw new DropRejected('Include and ignore patterns are too long.')
  }
  return { style: body.style, compress: body.compress, include, ignore }
}

function readFiles(value: unknown): DroppedFile[] {
  if (!Array.isArray(value)) throw new DropRejected('Dropped files must be a list.')
  return value.map((item) => {
    if (!item || typeof item !== 'object') throw new DropRejected('A dropped file was malformed.')
    const record = item as Record<string, unknown>
    if (typeof record.path !== 'string' || typeof record.content !== 'string') {
      throw new DropRejected('Each dropped file needs a relative path and text content.')
    }
    return { path: record.path, content: record.content }
  })
}

export async function handlePackRequest(body: unknown): Promise<RequestResult> {
  try {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new DropRejected('Pack request was malformed.')
    }
    const record = body as Record<string, unknown>
    const controls = readControls(record)
    const payload =
      record.source === 'sample'
        ? await packSample(controls)
        : record.source === 'drop'
          ? await packDropped(readFiles(record.files), controls)
          : null
    if (!payload) throw new DropRejected('Source must be the bundled sample or dropped files.')
    return { status: 200, json: payload }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Pack failed.'
    const status = error instanceof DropRejected ? 400 : 500
    return { status, json: { ok: false, error: message } }
  }
}
