export const MAX_IMAGE_BYTES = 2 * 1024 * 1024
export const MAX_PROMPT_CHARS = 400
export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const

export type ImageDraft = {
  name: string
  type: string
  size: number
}

export type ForgeDraft = {
  prompt: string
  image: ImageDraft | null
}

export type Validation =
  | { ok: true; prompt: string; image: ImageDraft | null }
  | { ok: false; error: string }

const EXTENSION_TYPES: Record<string, (typeof ACCEPTED_IMAGE_TYPES)[number]> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}

export function normalizeImageType(type: string): string {
  const value = type.trim().toLowerCase()
  if (value === 'image/jpg' || value === 'image/pjpeg') return 'image/jpeg'
  return value
}

export function imageTypeFromName(name: string): (typeof ACCEPTED_IMAGE_TYPES)[number] | null {
  const extension = name.split('.').pop()?.toLowerCase() ?? ''
  return EXTENSION_TYPES[extension] ?? null
}

export function resolveImageType(name: string, type: string): string {
  const normalized = normalizeImageType(type)
  if (ACCEPTED_IMAGE_TYPES.includes(normalized as (typeof ACCEPTED_IMAGE_TYPES)[number])) return normalized
  if (!normalized || normalized === 'application/octet-stream') {
    return imageTypeFromName(name) ?? normalized
  }
  return normalized
}

export function imageError(image: ImageDraft): string | null {
  const type = resolveImageType(image.name, image.type)
  if (!ACCEPTED_IMAGE_TYPES.includes(type as (typeof ACCEPTED_IMAGE_TYPES)[number])) {
    return 'Use a PNG, JPEG, or WebP image.'
  }
  if (!Number.isFinite(image.size) || image.size <= 0) return 'Image file is empty.'
  if (image.size > MAX_IMAGE_BYTES) return 'Image must be 2 MB or smaller.'
  if (!image.name.trim()) return 'Image is missing a file name.'
  return null
}

export function validateDraft(draft: ForgeDraft): Validation {
  const prompt = draft.prompt.trim()
  const image = draft.image
  if (!prompt && !image) return { ok: false, error: 'Add a prompt or a reference image.' }
  if (prompt.length > MAX_PROMPT_CHARS) {
    return { ok: false, error: `Prompt must be ${MAX_PROMPT_CHARS} characters or fewer.` }
  }
  if (image) {
    const error = imageError(image)
    if (error) return { ok: false, error }
    return { ok: true, prompt, image: { ...image, type: resolveImageType(image.name, image.type) } }
  }
  return { ok: true, prompt, image: null }
}
