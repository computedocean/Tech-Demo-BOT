import type { PaletteId } from "./colormaps.ts"
import { colorizeDepth } from "./colormaps.ts"

export type CompareMode = "split" | "side-by-side"

export type CompareLayout = {
  mode: CompareMode
  outputWidth: number
  outputHeight: number
  wipe: number
}

function clamp01(value: number): number {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

/** Describe the pixel layout for a split wipe or an RGB|depth pair. */
export function describeCompare(
  mode: CompareMode,
  width: number,
  height: number,
  wipe: number,
): CompareLayout {
  const clamped = clamp01(wipe)
  if (mode === "side-by-side") {
    return {
      mode,
      outputWidth: width * 2,
      outputHeight: height,
      wipe: clamped,
    }
  }
  return {
    mode,
    outputWidth: width,
    outputHeight: height,
    wipe: clamped,
  }
}

export type CompareImage = {
  pixels: Uint8ClampedArray
  width: number
  height: number
}

/**
 * Composite the source RGBA image with a colorized depth image.
 * Split keeps one frame and cuts at `wipe`. Side-by-side is an RGB|depth
 * pair in the spirit of the official script's hconcat, built in this app.
 */
export function compositeCompare(
  rgba: Uint8ClampedArray,
  depthColor: Uint8ClampedArray,
  width: number,
  height: number,
  mode: CompareMode,
  wipe: number,
): CompareImage {
  const expected = width * height * 4
  if (rgba.length !== expected || depthColor.length !== expected) {
    throw new Error("Compare images must be RGBA buffers of the same size")
  }
  const layout = describeCompare(mode, width, height, wipe)
  const pixels = new Uint8ClampedArray(layout.outputWidth * layout.outputHeight * 4)
  if (mode === "side-by-side") {
    for (let y = 0; y < height; y++) {
      const row = y * width * 4
      const dest = y * layout.outputWidth * 4
      pixels.set(rgba.subarray(row, row + width * 4), dest)
      pixels.set(depthColor.subarray(row, row + width * 4), dest + width * 4)
    }
    return { pixels, width: layout.outputWidth, height: layout.outputHeight }
  }
  const cut = Math.round(layout.wipe * width)
  for (let y = 0; y < height; y++) {
    const row = y * width * 4
    const left = cut * 4
    if (left > 0) pixels.set(rgba.subarray(row, row + left), row)
    if (left < width * 4) {
      pixels.set(depthColor.subarray(row + left, row + width * 4), row + left)
    }
  }
  return { pixels, width, height }
}

/** Colorize depth, then apply the split or side-by-side layout. */
export function renderCompare(
  rgba: Uint8ClampedArray,
  depth: ArrayLike<number>,
  width: number,
  height: number,
  palette: PaletteId,
  mode: CompareMode,
  wipe: number,
): CompareImage {
  const depthColor = colorizeDepth(depth, width, height, palette)
  return compositeCompare(rgba, depthColor, width, height, mode, wipe)
}
