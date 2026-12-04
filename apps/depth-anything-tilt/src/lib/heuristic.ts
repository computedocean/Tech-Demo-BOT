export const LOCAL_APPROXIMATION_LABEL =
  "Local approximation — not Depth Anything V2"

export const MAX_UPLOAD_BYTES = 1_500_000
export const MAX_UPLOAD_EDGE = 960
/** Longest source edge accepted before a pixel buffer is allocated. */
export const MAX_UPLOAD_SOURCE_EDGE = 8_192
/** Largest source canvas accepted before a pixel buffer is allocated. */
export const MAX_UPLOAD_PIXELS = 16_777_216

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"])

export class UploadRejected extends Error {
  constructor(message: string) {
    super(message)
    this.name = "UploadRejected"
  }
}

export function validateUpload(file: { size: number; type: string; name?: string }): void {
  const type = file.type.toLowerCase()
  const name = (file.name ?? "").toLowerCase()
  const typeOk = ALLOWED_TYPES.has(type)
  const nameOk = /\.(png|jpe?g|webp)$/.test(name)
  if (!typeOk && !nameOk) {
    throw new UploadRejected(
      "Use a PNG, JPEG, or WebP still. The current scene stays loaded.",
    )
  }
  if (file.size <= 0) {
    throw new UploadRejected("That file is empty. The current scene stays loaded.")
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadRejected(
      "That image is over the 1.5 MB local cap. The current scene stays loaded.",
    )
  }
}

export function assertDecodeBudget(width: number, height: number): void {
  const pixels = width * height
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 2 ||
    height < 2 ||
    width > MAX_UPLOAD_SOURCE_EDGE ||
    height > MAX_UPLOAD_SOURCE_EDGE ||
    pixels > MAX_UPLOAD_PIXELS
  ) {
    throw new UploadRejected(
      "That image canvas cannot be decoded locally. The current scene stays loaded.",
    )
  }
}

function boxBlur(
  source: Float32Array,
  width: number,
  height: number,
  radius: number,
): Float32Array {
  const temp = new Float32Array(source.length)
  const out = new Float32Array(source.length)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0
      let count = 0
      for (let offset = -radius; offset <= radius; offset++) {
        const sampleX = Math.min(width - 1, Math.max(0, x + offset))
        sum += source[y * width + sampleX] ?? 0
        count += 1
      }
      temp[y * width + x] = sum / count
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0
      let count = 0
      for (let offset = -radius; offset <= radius; offset++) {
        const sampleY = Math.min(height - 1, Math.max(0, y + offset))
        sum += temp[sampleY * width + x] ?? 0
        count += 1
      }
      out[y * width + x] = sum / count
    }
  }
  return out
}

/**
 * In-browser relative-depth guess from luminance, a ground-plane prior,
 * and local contrast. It does not download weights and it is not
 * Depth Anything V2.
 */
export function estimateDepth(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  if (width < 2 || height < 2) {
    throw new Error("Image is too small for the local depth approximation")
  }
  if (rgba.length !== width * height * 4) {
    throw new Error("RGBA buffer does not match width and height")
  }
  const count = width * height
  const luminance = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const offset = i * 4
    const red = rgba[offset] ?? 0
    const green = rgba[offset + 1] ?? 0
    const blue = rgba[offset + 2] ?? 0
    luminance[i] = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255
  }
  const blur = boxBlur(luminance, width, height, 2)
  const depth = new Float32Array(count)
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (let y = 0; y < height; y++) {
    const ground = y / (height - 1)
    for (let x = 0; x < width; x++) {
      const index = y * width + x
      const detail = Math.min(1, Math.abs((luminance[index] ?? 0) - (blur[index] ?? 0)) * 5)
      const value = 0.62 * ground + 0.23 * (luminance[index] ?? 0) + 0.15 * detail
      depth[index] = value
      if (value < min) min = value
      if (value > max) max = value
    }
  }
  const span = max - min || 1
  for (let i = 0; i < count; i++) {
    depth[i] = ((depth[i] ?? 0) - min) / span
  }
  return depth
}
