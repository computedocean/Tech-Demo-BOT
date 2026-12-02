export type ImageSize = {
  width: number
  height: number
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  if (offset < 0 || offset + length > bytes.length) return ""
  let text = ""
  for (let index = 0; index < length; index++) {
    text += String.fromCharCode(bytes[offset + index] ?? 0)
  }
  return text
}

function readUint32BE(bytes: Uint8Array, offset: number): number | null {
  if (offset + 4 > bytes.length) return null
  return (
    ((bytes[offset] ?? 0) << 24) |
    ((bytes[offset + 1] ?? 0) << 16) |
    ((bytes[offset + 2] ?? 0) << 8) |
    (bytes[offset + 3] ?? 0)
  ) >>> 0
}

function positive(width: number, height: number): ImageSize | null {
  if (!Number.isInteger(width) || !Number.isInteger(height)) return null
  if (width < 1 || height < 1) return null
  return { width, height }
}

function readPngSize(bytes: Uint8Array): ImageSize | null {
  if (ascii(bytes, 0, 8) !== "\u0089PNG\r\n\u001a\n") return null
  if (ascii(bytes, 12, 4) !== "IHDR") return null
  const width = readUint32BE(bytes, 16)
  const height = readUint32BE(bytes, 20)
  if (width === null || height === null) return null
  return positive(width, height)
}

function readJpegSize(bytes: Uint8Array): ImageSize | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  let offset = 2
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) return null
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1
    if (offset >= bytes.length) return null
    const marker = bytes[offset] ?? 0
    offset += 1
    if (marker === 0xd9 || marker === 0xda) return null
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    if (offset + 1 >= bytes.length) return null
    const length = ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0)
    if (length < 2 || offset + length > bytes.length) return null
    const startOfFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    if (startOfFrame) {
      if (length < 7 || offset + 6 >= bytes.length) return null
      const height = ((bytes[offset + 3] ?? 0) << 8) | (bytes[offset + 4] ?? 0)
      const width = ((bytes[offset + 5] ?? 0) << 8) | (bytes[offset + 6] ?? 0)
      return positive(width, height)
    }
    offset += length
  }
  return null
}

function readWebpSize(bytes: Uint8Array): ImageSize | null {
  if (ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP") return null
  const chunk = ascii(bytes, 12, 4)
  if (chunk === "VP8X") {
    if (bytes.length < 30) return null
    const width = 1 + (bytes[24] ?? 0) + ((bytes[25] ?? 0) << 8) + ((bytes[26] ?? 0) << 16)
    const height = 1 + (bytes[27] ?? 0) + ((bytes[28] ?? 0) << 8) + ((bytes[29] ?? 0) << 16)
    return positive(width, height)
  }
  if (chunk === "VP8 ") {
    if (bytes.length < 30) return null
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null
    const width = ((bytes[26] ?? 0) | ((bytes[27] ?? 0) << 8)) & 0x3fff
    const height = ((bytes[28] ?? 0) | ((bytes[29] ?? 0) << 8)) & 0x3fff
    return positive(width, height)
  }
  if (chunk === "VP8L") {
    if (bytes.length < 25 || bytes[20] !== 0x2f) return null
    const first = bytes[21] ?? 0
    const second = bytes[22] ?? 0
    const third = bytes[23] ?? 0
    const fourth = bytes[24] ?? 0
    const width = 1 + (((second & 0x3f) << 8) | first)
    const height = 1 + (((fourth & 0x0f) << 10) | (third << 2) | ((second & 0xc0) >> 6))
    return positive(width, height)
  }
  return null
}

/** Width and height from a PNG, JPEG, or WebP header. Does not decode pixels. */
export function readImageSize(bytes: Uint8Array): ImageSize | null {
  if (bytes.length >= 24 && ascii(bytes, 0, 8) === "\u0089PNG\r\n\u001a\n") return readPngSize(bytes)
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) return readJpegSize(bytes)
  if (bytes.length >= 30 && ascii(bytes, 0, 4) === "RIFF") return readWebpSize(bytes)
  return null
}

export function fitWithinEdge(
  width: number,
  height: number,
  maxEdge: number,
): ImageSize {
  const longEdge = Math.max(width, height)
  const scale = longEdge > maxEdge ? maxEdge / longEdge : 1
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}
