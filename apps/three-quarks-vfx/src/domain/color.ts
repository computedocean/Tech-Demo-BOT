export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

function clamp01(value: number) {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

function round3(value: number) {
  return Math.round(value * 1000) / 1000
}

/** Original HSL ramp. Lightness stays high so additive sprites stay visible. */
export function hueToRgba(hue: number, alpha = 1): Rgba {
  const wrapped = ((hue % 360) + 360) % 360
  const saturation = 0.78
  const lightness = 0.6
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const section = wrapped / 60
  const x = chroma * (1 - Math.abs((section % 2) - 1))
  let red = 0
  let green = 0
  let blue = 0
  if (section < 1) {
    red = chroma
    green = x
  } else if (section < 2) {
    red = x
    green = chroma
  } else if (section < 3) {
    green = chroma
    blue = x
  } else if (section < 4) {
    green = x
    blue = chroma
  } else if (section < 5) {
    red = x
    blue = chroma
  } else {
    red = chroma
    blue = x
  }
  const match = lightness - chroma / 2
  return {
    r: round3(clamp01(red + match)),
    g: round3(clamp01(green + match)),
    b: round3(clamp01(blue + match)),
    a: round3(clamp01(alpha)),
  }
}
