// Display ramps for the inspector. Spectral_r follows matplotlib's Spectral
// colormap reversed, which is the ramp official Depth Anything run.py uses
// unless --grayscale is set. Inferno and turbo are extra viewer palettes.
// Stops are sampled from the matplotlib color tables for display only.

export type PaletteId = "grayscale" | "spectral_r" | "inferno" | "turbo"

export const PALETTES: readonly PaletteId[] = [
  "grayscale",
  "spectral_r",
  "inferno",
  "turbo",
]

export const PALETTE_LABELS: Record<PaletteId, string> = {
  grayscale: "Grayscale",
  spectral_r: "Spectral_r",
  inferno: "Inferno",
  turbo: "Turbo",
}

const SPECTRAL_R: ReadonlyArray<readonly [number, number, number]> = [
  [94, 79, 162],
  [50, 136, 189],
  [102, 194, 165],
  [171, 221, 164],
  [230, 245, 152],
  [255, 255, 191],
  [254, 224, 139],
  [253, 174, 97],
  [244, 109, 67],
  [213, 62, 79],
  [158, 1, 66],
]

const INFERNO: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 4],
  [4, 3, 18],
  [11, 7, 36],
  [21, 11, 55],
  [33, 12, 74],
  [47, 10, 91],
  [61, 9, 101],
  [74, 12, 107],
  [87, 16, 110],
  [100, 21, 110],
  [113, 25, 110],
  [125, 30, 109],
  [138, 34, 106],
  [151, 39, 102],
  [163, 44, 97],
  [176, 49, 91],
  [188, 55, 84],
  [198, 61, 77],
  [208, 69, 69],
  [218, 78, 60],
  [227, 89, 51],
  [235, 100, 41],
  [241, 113, 31],
  [246, 126, 20],
  [249, 140, 10],
  [251, 155, 6],
  [252, 170, 15],
  [251, 186, 31],
  [249, 201, 50],
  [245, 217, 73],
  [242, 232, 101],
  [243, 245, 134],
  [252, 255, 164],
]

const TURBO: ReadonlyArray<readonly [number, number, number]> = [
  [48, 18, 59],
  [57, 42, 115],
  [64, 64, 162],
  [68, 86, 199],
  [70, 107, 227],
  [70, 128, 246],
  [66, 148, 255],
  [55, 168, 250],
  [40, 188, 235],
  [28, 205, 216],
  [24, 221, 194],
  [31, 233, 175],
  [50, 242, 152],
  [78, 249, 125],
  [109, 254, 98],
  [139, 255, 75],
  [164, 252, 60],
  [183, 247, 53],
  [203, 237, 52],
  [221, 224, 55],
  [236, 209, 58],
  [247, 193, 58],
  [253, 174, 53],
  [254, 153, 44],
  [251, 129, 34],
  [245, 105, 24],
  [236, 83, 15],
  [225, 65, 9],
  [210, 49, 5],
  [193, 35, 2],
  [172, 23, 1],
  [149, 13, 1],
  [122, 4, 3],
]

function clamp01(value: number): number {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

function sampleStops(
  stops: ReadonlyArray<readonly [number, number, number]>,
  t: number,
): [number, number, number] {
  const x = clamp01(t) * (stops.length - 1)
  const index = Math.floor(x)
  const next = Math.min(index + 1, stops.length - 1)
  const blend = x - index
  const a = stops[index] ?? stops[0]!
  const b = stops[next] ?? a
  return [
    Math.round(a[0] + (b[0] - a[0]) * blend),
    Math.round(a[1] + (b[1] - a[1]) * blend),
    Math.round(a[2] + (b[2] - a[2]) * blend),
  ]
}

/** Map one normalized depth sample to an 8-bit RGB triple. */
export function samplePalette(palette: PaletteId, t: number): [number, number, number] {
  const x = clamp01(t)
  if (palette === "grayscale") {
    const gray = Math.round(x * 255)
    return [gray, gray, gray]
  }
  if (palette === "spectral_r") return sampleStops(SPECTRAL_R, x)
  if (palette === "inferno") return sampleStops(INFERNO, x)
  return sampleStops(TURBO, x)
}

/**
 * Colorize a scalar depth buffer for display.
 * Values are stretched to the buffer's own min/max. That is a display
 * normalization of relative depth, not a metric conversion.
 */
export function colorizeDepth(
  depth: ArrayLike<number>,
  width: number,
  height: number,
  palette: PaletteId,
): Uint8ClampedArray {
  if (width < 1 || height < 1) throw new Error("Depth map has no pixels")
  if (depth.length !== width * height) {
    throw new Error("Depth map does not match its dimensions")
  }
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (let i = 0; i < depth.length; i++) {
    const value = depth[i] ?? 0
    if (value < min) min = value
    if (value > max) max = value
  }
  const span = max - min || 1
  const out = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < depth.length; i++) {
    const t = ((depth[i] ?? 0) - min) / span
    const [r, g, b] = samplePalette(palette, t)
    const offset = i * 4
    out[offset] = r
    out[offset + 1] = g
    out[offset + 2] = b
    out[offset + 3] = 255
  }
  return out
}
