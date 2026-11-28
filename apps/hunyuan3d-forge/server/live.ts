const MAX_IMAGE_BYTES = 2 * 1024 * 1024

export type ServerEnv = {
  HUNYUAN3D_API_BASE?: string
  HUNYUAN3D_API_TOKEN?: string
}

export type LiveConfig = { enabled: false } | { enabled: true; base: string; token: string | null }

export function readLiveConfig(env: ServerEnv): LiveConfig {
  const base = env.HUNYUAN3D_API_BASE?.trim() ?? ''
  if (!base) return { enabled: false }
  let url: URL
  try {
    url = new URL(base)
  } catch {
    return { enabled: false }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { enabled: false }
  const token = env.HUNYUAN3D_API_TOKEN?.trim() || null
  return { enabled: true, base: base.replace(/\/+$/, ''), token }
}

export type FetchLike = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{
  ok: boolean
  status: number
  headers: { get(name: string): string | null }
  json: () => Promise<unknown>
  arrayBuffer: () => Promise<ArrayBuffer>
}>

type StatusPayload = {
  uid?: string
  status?: string
  model_base64?: string
  message?: string
}

function headersFor(token: string | null): Record<string, string> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  return headers
}

function publicError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Live request failed.'
  if (/bearer|token|authorization/i.test(message)) return 'Live request failed.'
  return message.slice(0, 180) || 'Live request failed.'
}

function decodeBase64(value: string): Uint8Array {
  const cleaned = value.replace(/^data:.*?;base64,/, '').replace(/\s/g, '')
  const buffer = Buffer.from(cleaned, 'base64')
  return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
}

function isGlb(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 12 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46
}

export const LIVE_POLL_INTERVAL_MS = 1500
export const LIVE_MAX_POLLS = 120

export async function requestLiveGlb(
  input: { text: string; imageBase64: string | null },
  config: { base: string; token: string | null },
  fetchImpl: FetchLike,
  options?: { maxPolls?: number; wait?: (ms: number) => Promise<void> },
): Promise<Uint8Array> {
  const headers = { ...headersFor(config.token), 'content-type': 'application/json' }
  const payload: { text?: string; image?: string; texture: boolean; type: string } = {
    texture: true,
    type: 'glb',
  }
  if (input.text) payload.text = input.text
  if (input.imageBase64) payload.image = input.imageBase64
  const started = await fetchImpl(`${config.base}/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  })
  if (!started.ok) throw new Error(`Live endpoint returned ${started.status}.`)
  const contentType = started.headers.get('content-type') ?? ''
  if (contentType.includes('model/gltf') || contentType.includes('application/octet-stream')) {
    const bytes = new Uint8Array(await started.arrayBuffer())
    if (!isGlb(bytes)) throw new Error('Live endpoint returned a non-GLB body.')
    return bytes
  }
  const first = (await started.json()) as StatusPayload
  if (typeof first.model_base64 === 'string' && first.model_base64) {
    const bytes = decodeBase64(first.model_base64)
    if (!isGlb(bytes)) throw new Error('Live endpoint returned a non-GLB body.')
    return bytes
  }
  if (!first.uid) throw new Error('Live endpoint did not return a job id.')
  const maxPolls = options?.maxPolls ?? LIVE_MAX_POLLS
  const wait = options?.wait ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)))
  for (let attempt = 0; attempt < maxPolls; attempt += 1) {
    await wait(LIVE_POLL_INTERVAL_MS)
    const status = await fetchImpl(`${config.base}/status/${encodeURIComponent(first.uid)}`, {
      headers: headersFor(config.token),
    })
    if (!status.ok) throw new Error(`Status check returned ${status.status}.`)
    const row = (await status.json()) as StatusPayload
    if (row.status === 'completed' && row.model_base64) {
      const bytes = decodeBase64(row.model_base64)
      if (!isGlb(bytes)) throw new Error('Live endpoint returned a non-GLB body.')
      return bytes
    }
    if (row.status === 'error' || row.status === 'failed') throw new Error(row.message || 'Live job failed.')
  }
  throw new Error('Live job timed out.')
}

export type GenerateResponse = {
  status: number
  json:
    | { mode: 'mock'; notice: string | null }
    | { mode: 'live'; glbBase64: string }
    | { mode: 'error'; error: string; notice: string }
}

type GenerateBody = {
  text?: unknown
  imageBase64?: unknown
  imageMime?: unknown
  useLive?: unknown
}

function estimatedBytes(base64: string): number {
  const cleaned = base64.replace(/\s/g, '')
  return Math.floor((cleaned.length * 3) / 4)
}

export async function handleGenerateRequest(
  body: unknown,
  env: ServerEnv,
  fetchImpl: FetchLike,
  options?: { maxPolls?: number; wait?: (ms: number) => Promise<void> },
): Promise<GenerateResponse> {
  const record = (body && typeof body === 'object' ? body : {}) as GenerateBody
  const text = typeof record.text === 'string' ? record.text.trim() : ''
  const imageBase64 = typeof record.imageBase64 === 'string' ? record.imageBase64.trim() : ''
  const imageMime = typeof record.imageMime === 'string' ? record.imageMime.toLowerCase() : ''
  const useLive = record.useLive === true
  if (!text && !imageBase64) {
    return { status: 400, json: { mode: 'error', error: 'Add a prompt or a reference image.', notice: '' } }
  }
  if (imageBase64) {
    if (imageMime && !['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(imageMime)) {
      return { status: 400, json: { mode: 'error', error: 'Use a PNG, JPEG, or WebP image.', notice: '' } }
    }
    if (estimatedBytes(imageBase64) > MAX_IMAGE_BYTES + 16) {
      return { status: 400, json: { mode: 'error', error: 'Image must be 2 MB or smaller.', notice: '' } }
    }
  }
  if (!useLive || !readLiveConfig(env).enabled) {
    const notice = useLive ? 'Live adapter is off. Showing a mock fixture.' : null
    return { status: 200, json: { mode: 'mock', notice } }
  }
  const config = readLiveConfig(env)
  if (!config.enabled) return { status: 200, json: { mode: 'mock', notice: 'Live adapter is off. Showing a mock fixture.' } }
  try {
    const bytes = await requestLiveGlb({ text, imageBase64: imageBase64 || null }, config, fetchImpl, options)
    return { status: 200, json: { mode: 'live', glbBase64: Buffer.from(bytes).toString('base64') } }
  } catch (error) {
    return {
      status: 200,
      json: {
        mode: 'error',
        error: publicError(error),
        notice: 'Live request failed. Showing a mock fixture.',
      },
    }
  }
}
