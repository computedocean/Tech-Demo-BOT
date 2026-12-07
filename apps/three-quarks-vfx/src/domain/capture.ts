export interface ScreenshotSource {
  toBlob?: (callback: (blob: Blob | null) => void, type?: string) => void
  toDataURL?: (type?: string) => string
}

export interface ClipRecorder {
  start: (timeslice?: number) => void
  stop: () => void
  ondataavailable: ((event: { data: Blob }) => void) | null
  onstop: (() => void) | null
  onerror: ((event: unknown) => void) | null
}

export type ClipRecorderConstructor = new (
  stream: unknown,
  options?: { mimeType?: string; videoBitsPerSecond?: number },
) => ClipRecorder

export type ClipResult = { status: 'recorded'; blob: Blob } | { status: 'skipped'; reason: string }

const PNG = 'image/png'

export async function captureScreenshot(source: ScreenshotSource): Promise<Blob | string> {
  if (typeof source.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => {
      source.toBlob?.((result) => resolve(result), PNG)
    })
    if (blob) {
      if (blob.type === PNG) return blob
      return new Blob([blob], { type: PNG })
    }
  }
  if (typeof source.toDataURL === 'function') {
    const url = source.toDataURL(PNG)
    if (typeof url === 'string' && url.startsWith('data:image/png')) return url
  }
  throw new Error('This canvas cannot produce a PNG screenshot')
}

function globalRecorder(): ClipRecorderConstructor | undefined {
  const candidate = (globalThis as { MediaRecorder?: ClipRecorderConstructor }).MediaRecorder
  return typeof candidate === 'function' ? candidate : undefined
}

export async function captureClip(options: {
  stream: unknown
  durationMs?: number
  recorder?: ClipRecorderConstructor | null
  mimeType?: string
}): Promise<ClipResult> {
  const Recorder = options.recorder === null ? undefined : (options.recorder ?? globalRecorder())
  if (!Recorder || options.stream == null) {
    return { status: 'skipped', reason: 'MediaRecorder is unavailable' }
  }

  const durationMs = options.durationMs ?? 2000
  let recorder: ClipRecorder
  try {
    recorder = options.mimeType
      ? new Recorder(options.stream, { mimeType: options.mimeType, videoBitsPerSecond: 900_000 })
      : new Recorder(options.stream, { videoBitsPerSecond: 900_000 })
  } catch {
    try {
      recorder = new Recorder(options.stream)
    } catch {
      return { status: 'skipped', reason: 'MediaRecorder could not start' }
    }
  }

  try {
    const chunks: Blob[] = []
    const blob = await new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunks.push(event.data)
      }
      recorder.onerror = () => reject(new Error('clip recorder error'))
      recorder.onstop = () => resolve(new Blob(chunks, { type: options.mimeType ?? 'video/webm' }))
      recorder.start()
      setTimeout(() => {
        try {
          recorder.stop()
        } catch (error) {
          reject(error)
        }
      }, durationMs)
    })
    return { status: 'recorded', blob }
  } catch {
    return { status: 'skipped', reason: 'clip capture failed' }
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function downloadDataUrl(url: string, filename: string) {
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
}

export function extensionForClip(mimeType: string | undefined) {
  const mime = (mimeType ?? '').toLowerCase()
  if (mime.includes('mp4')) return 'mp4'
  return 'webm'
}

export function preferredClipMime() {
  const Recorder = globalRecorder() as (ClipRecorderConstructor & { isTypeSupported?: (type: string) => boolean }) | undefined
  if (!Recorder || typeof Recorder.isTypeSupported !== 'function') return undefined
  const types = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4']
  return types.find((type) => Recorder.isTypeSupported?.(type))
}
