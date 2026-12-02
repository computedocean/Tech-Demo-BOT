export const SCENE_WIDTH = 480
export const SCENE_HEIGHT = 270

export const FIXTURE_LABEL =
  "Precomputed fixture. Monocular-style relative depth authored with this scene, not an official Depth Anything V2 output."

export const SCENE_CATALOG = [
  {
    id: "lantern-terrace",
    title: "Lantern terrace",
    summary: "Dusk stone bands and three lamps.",
    rgbUrl: "/scenes/lantern-terrace.png",
    depthUrl: "/scenes/lantern-terrace-depth.png",
  },
  {
    id: "crate-quay",
    title: "Crate quay",
    summary: "A timber pier, water, and stacked crates.",
    rgbUrl: "/scenes/crate-quay.png",
    depthUrl: "/scenes/crate-quay-depth.png",
  },
  {
    id: "ring-orchard",
    title: "Ring orchard",
    summary: "Round canopies along a path.",
    rgbUrl: "/scenes/ring-orchard.png",
    depthUrl: "/scenes/ring-orchard-depth.png",
  },
  {
    id: "window-ridge",
    title: "Window ridge",
    summary: "A night facade, recessed windows, a near balcony.",
    rgbUrl: "/scenes/window-ridge.png",
    depthUrl: "/scenes/window-ridge-depth.png",
  },
] as const

export type SceneId = (typeof SCENE_CATALOG)[number]["id"]
export type SceneDefinition = (typeof SCENE_CATALOG)[number]

type RGB = [number, number, number]

export type SceneBuffers = {
  width: number
  height: number
  rgb: Uint8Array
  depth: Uint8Array
}

function createBuffers(width = SCENE_WIDTH, height = SCENE_HEIGHT): SceneBuffers {
  return {
    width,
    height,
    rgb: new Uint8Array(width * height * 3),
    depth: new Uint8Array(width * height),
  }
}

function clampByte(value: number): number {
  if (value < 0) return 0
  if (value > 255) return 255
  return Math.round(value)
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ]
}

function put(buf: SceneBuffers, x: number, y: number, color: RGB, depth: number): void {
  const xi = x | 0
  const yi = y | 0
  if (xi < 0 || yi < 0 || xi >= buf.width || yi >= buf.height) return
  const index = yi * buf.width + xi
  const offset = index * 3
  buf.rgb[offset] = clampByte(color[0])
  buf.rgb[offset + 1] = clampByte(color[1])
  buf.rgb[offset + 2] = clampByte(color[2])
  buf.depth[index] = clampByte(depth * 255)
}

function blend(buf: SceneBuffers, x: number, y: number, color: RGB, alpha: number): void {
  const xi = x | 0
  const yi = y | 0
  if (xi < 0 || yi < 0 || xi >= buf.width || yi >= buf.height) return
  const offset = (yi * buf.width + xi) * 3
  const amount = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha
  buf.rgb[offset] = clampByte((buf.rgb[offset] ?? 0) * (1 - amount) + color[0] * amount)
  buf.rgb[offset + 1] = clampByte(
    (buf.rgb[offset + 1] ?? 0) * (1 - amount) + color[1] * amount,
  )
  buf.rgb[offset + 2] = clampByte(
    (buf.rgb[offset + 2] ?? 0) * (1 - amount) + color[2] * amount,
  )
}

function fillRect(
  buf: SceneBuffers,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: RGB,
  depth: number,
): void {
  const left = Math.max(0, Math.floor(Math.min(x0, x1)))
  const right = Math.min(buf.width, Math.ceil(Math.max(x0, x1)))
  const top = Math.max(0, Math.floor(Math.min(y0, y1)))
  const bottom = Math.min(buf.height, Math.ceil(Math.max(y0, y1)))
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) put(buf, x, y, color, depth)
  }
}

function fillCircle(
  buf: SceneBuffers,
  cx: number,
  cy: number,
  radius: number,
  color: RGB,
  depth: number,
): void {
  const r2 = radius * radius
  const left = Math.floor(cx - radius)
  const right = Math.ceil(cx + radius)
  const top = Math.floor(cy - radius)
  const bottom = Math.ceil(cy + radius)
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const dx = x - cx
      const dy = y - cy
      if (dx * dx + dy * dy <= r2) put(buf, x, y, color, depth)
    }
  }
}

function fillEllipse(
  buf: SceneBuffers,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: RGB,
  depth: number,
): void {
  if (rx <= 0 || ry <= 0) return
  const left = Math.floor(cx - rx)
  const right = Math.ceil(cx + rx)
  const top = Math.floor(cy - ry)
  const bottom = Math.ceil(cy + ry)
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const nx = (x - cx) / rx
      const ny = (y - cy) / ry
      if (nx * nx + ny * ny <= 1) put(buf, x, y, color, depth)
    }
  }
}

function glow(
  buf: SceneBuffers,
  cx: number,
  cy: number,
  radius: number,
  color: RGB,
  peak: number,
): void {
  const left = Math.floor(cx - radius)
  const right = Math.ceil(cx + radius)
  const top = Math.floor(cy - radius)
  const bottom = Math.ceil(cy + radius)
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const dx = x - cx
      const dy = y - cy
      const distance = Math.hypot(dx, dy)
      if (distance > radius) continue
      blend(buf, x, y, color, peak * (1 - distance / radius) ** 2)
    }
  }
}

function paintBand(
  buf: SceneBuffers,
  y0: number,
  y1: number,
  color: RGB,
  depth: number,
): void {
  for (let y = y0; y < y1; y++) {
    const local = (y - y0) / Math.max(1, y1 - y0)
    const shade = local < 0.06 ? 0.7 : 1
    const base = mix(color, [20, 12, 8], 1 - shade)
    const groove = (y - y0) % 9 === 0 ? mix(base, [30, 18, 12], 0.4) : base
    for (let x = 0; x < buf.width; x++) put(buf, x, y, groove, depth)
  }
}

function paintLanternTerrace(buf: SceneBuffers): void {
  for (let y = 0; y < buf.height; y++) {
    const t = y / 150
    const color =
      y < 150
        ? mix([16, 26, 58], [214, 132, 78], Math.min(1, t))
        : ([214, 132, 78] as RGB)
    const depth = 0.04 + Math.min(y, 150) / 150 * 0.08
    for (let x = 0; x < buf.width; x++) put(buf, x, y, color, depth)
  }
  fillCircle(buf, 392, 42, 16, [244, 226, 186], 0.05)
  fillEllipse(buf, 150, 154, 130, 22, [78, 70, 96], 0.14)
  fillEllipse(buf, 300, 158, 170, 26, [108, 90, 102], 0.18)
  paintBand(buf, 162, 198, [186, 160, 132], 0.4)
  paintBand(buf, 198, 232, [154, 126, 100], 0.58)
  paintBand(buf, 232, buf.height, [124, 98, 78], 0.74)
  const lamps = [
    { x: 248, y: 174, r: 7, depth: 0.52 },
    { x: 128, y: 206, r: 12, depth: 0.7 },
    { x: 356, y: 228, r: 16, depth: 0.88 },
  ]
  for (const lamp of lamps) {
    fillRect(buf, lamp.x - 2, lamp.y, lamp.x + 3, lamp.y + 36, [62, 44, 36], lamp.depth)
    glow(buf, lamp.x, lamp.y, lamp.r * 3.1, [255, 176, 72], 0.85)
    fillCircle(buf, lamp.x, lamp.y, lamp.r, [255, 206, 112], lamp.depth)
    fillCircle(buf, lamp.x - lamp.r * 0.2, lamp.y - lamp.r * 0.25, lamp.r * 0.4, [255, 236, 196], lamp.depth)
  }
  fillRect(buf, 18, 248, 462, 256, [64, 46, 38], 0.95)
  for (let x = 36; x < 450; x += 42) {
    fillRect(buf, x, 232, x + 7, 268, [48, 34, 28], 0.98)
  }
}

function paintCrate(
  buf: SceneBuffers,
  x: number,
  y: number,
  w: number,
  h: number,
  depth: number,
  body: RGB,
): void {
  const top = mix(body, [255, 232, 200], 0.42)
  const side = mix(body, [24, 14, 8], 0.38)
  const lip = 12
  const skew = 10
  for (let row = 0; row < lip; row++) {
    const t = row / lip
    const inset = Math.round((1 - t) * skew)
    fillRect(buf, x + inset, y - lip + row, x + w + Math.round(t * skew), y - lip + row + 1, top, depth)
  }
  fillRect(buf, x, y, x + w, y + h, body, depth)
  fillRect(buf, x + w, y, x + w + skew, y + h, side, depth)
  fillRect(buf, x + 7, y + 8, x + w - 7, y + 12, mix(body, [20, 10, 0], 0.28), depth)
  fillRect(buf, x + 7, y + h * 0.55, x + w - 7, y + h * 0.55 + 4, mix(body, [20, 10, 0], 0.28), depth)
}

function paintCrateQuay(buf: SceneBuffers): void {
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      if (y < 98) {
        const t = y / 98
        put(buf, x, y, mix([156, 198, 208], [236, 214, 176], t), 0.06 + t * 0.04)
      } else {
        const wave = 0.5 + 0.5 * Math.sin(x * 0.045 + y * 0.22)
        const stripe = y % 11 < 2 ? 0.35 : 0
        const color = mix([22, 86, 98], [64, 140, 146], Math.min(1, wave * 0.55 + stripe))
        const depth = 0.16 + ((y - 98) / 172) * 0.1
        put(buf, x, y, color, depth)
      }
    }
  }
  fillCircle(buf, 400, 46, 18, [255, 214, 132], 0.05)
  paintCrate(buf, 292, 124, 52, 40, 0.4, [176, 122, 70])
  paintCrate(buf, 348, 138, 72, 56, 0.56, [146, 92, 54])
  for (let x = 0; x < 230; x++) {
    for (let y = 168; y < buf.height; y++) {
      const plank = Math.floor(x / 16) % 2 === 0 ? [168, 118, 68] : [148, 100, 54]
      const seam = x % 16 === 0 ? mix(plank as RGB, [40, 24, 12], 0.45) : (plank as RGB)
      const edge = y < 176 ? mix(seam, [220, 180, 120], 0.35) : seam
      put(buf, x, y, edge, 0.76)
    }
  }
  paintCrate(buf, 150, 186, 96, 70, 0.88, [186, 104, 52])
  fillRect(buf, 74, 176, 86, 214, [52, 56, 62], 0.92)
  fillCircle(buf, 80, 172, 12, [70, 74, 80], 0.93)
  for (let i = 0; i < 48; i++) {
    const t = i / 47
    const x = 92 + t * 62
    const y = 188 + Math.sin(t * Math.PI) * 16
    fillCircle(buf, x, y, 1.6, [92, 64, 40], 0.9)
  }
}

function paintRingOrchard(buf: SceneBuffers): void {
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      if (y < 108) {
        const t = y / 108
        put(buf, x, y, mix([108, 170, 210], [214, 226, 186], t), 0.05 + t * 0.04)
      } else {
        const t = (y - 108) / (buf.height - 108)
        put(buf, x, y, mix([112, 158, 82], [48, 92, 46], t), 0.2 + t * 0.55)
      }
    }
  }
  for (let y = 116; y < buf.height; y++) {
    const t = (y - 116) / (buf.height - 116)
    const half = 16 + t * 86
    const ground = 0.22 + ((y - 108) / (buf.height - 108)) * 0.55
    fillRect(buf, 246 - half, y, 246 + half, y + 1, [198, 176, 122], ground + 0.05)
  }
  const trees = [
    { x: 96, y: 132, r: 18 },
    { x: 392, y: 136, r: 20 },
    { x: 168, y: 150, r: 26 },
    { x: 328, y: 162, r: 28 },
    { x: 64, y: 190, r: 34 },
    { x: 418, y: 198, r: 36 },
    { x: 246, y: 214, r: 48 },
  ]
  for (const tree of trees) {
    const ground = 0.22 + Math.max(0, (tree.y - 108) / (buf.height - 108)) * 0.55
    const depth = Math.min(0.96, ground + 0.14)
    fillRect(buf, tree.x - 4, tree.y, tree.x + 4, tree.y + tree.r * 0.85, [96, 68, 44], depth)
    fillCircle(buf, tree.x, tree.y, tree.r, [42, 104, 52], depth)
    fillCircle(buf, tree.x - tree.r * 0.22, tree.y - tree.r * 0.28, tree.r * 0.55, [86, 146, 70], depth)
  }
  const fruit = [
    [230, 200],
    [258, 206],
    [246, 188],
    [268, 192],
    [224, 214],
  ]
  for (const [x, y] of fruit) {
    fillCircle(buf, x!, y!, 4, [214, 86, 58], 0.94)
  }
}

function paintWindowRidge(buf: SceneBuffers): void {
  for (let y = 0; y < buf.height; y++) {
    const t = y / buf.height
    const color = mix([14, 20, 46], [54, 42, 74], Math.min(1, t * 1.3))
    for (let x = 0; x < buf.width; x++) put(buf, x, y, color, 0.04 + t * 0.04)
  }
  for (let y = 8; y < 86; y += 7) {
    for (let x = 12; x < buf.width; x += 11) {
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
      const frac = n - Math.floor(n)
      if (frac > 0.82) put(buf, x, y, [230, 226, 210], 0.05)
    }
  }
  fillCircle(buf, 406, 40, 16, [236, 228, 200], 0.06)
  fillRect(buf, 78, 78, 402, buf.height, [68, 74, 86], 0.5)
  fillRect(buf, 78, 78, 402, 92, [96, 102, 116], 0.52)
  const cellW = 52
  const cellH = 28
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      const x = 108 + col * cellW
      const y = 104 + row * cellH
      const lit = (col + row) % 3 !== 0
      fillRect(
        buf,
        x,
        y,
        x + 34,
        y + 20,
        lit ? [242, 176, 92] : [26, 32, 48],
        lit ? 0.4 : 0.34,
      )
    }
  }
  fillRect(buf, 64, 206, 418, 232, [118, 76, 58], 0.78)
  fillRect(buf, 64, 232, 418, 242, [72, 46, 38], 0.7)
  for (let x = 78; x < 410; x += 26) {
    fillRect(buf, x, 186, x + 5, 208, [196, 174, 146], 0.9)
  }
  fillRect(buf, 70, 200, 412, 206, [214, 196, 170], 0.92)
  fillRect(buf, 0, 248, buf.width, buf.height, [40, 38, 44], 0.97)
  fillRect(buf, 0, 248, buf.width, 252, [86, 82, 78], 0.94)
}

/** Original illustration used only as an upload sample. It is not a bundled scene. */
export function renderUploadSample(): SceneBuffers {
  const buf = createBuffers(192, 108)
  for (let y = 0; y < buf.height; y++) {
    const t = y / (buf.height - 1)
    const color = mix([28, 48, 92], [232, 196, 140], t)
    for (let x = 0; x < buf.width; x++) put(buf, x, y, color, 0.2 + t * 0.5)
  }
  fillCircle(buf, 48, 36, 16, [244, 232, 196], 0.35)
  fillCircle(buf, 96, 58, 22, [186, 92, 64], 0.62)
  fillCircle(buf, 146, 78, 18, [64, 140, 120], 0.84)
  return buf
}

const PAINTERS: Record<SceneId, (buf: SceneBuffers) => void> = {
  "lantern-terrace": paintLanternTerrace,
  "crate-quay": paintCrateQuay,
  "ring-orchard": paintRingOrchard,
  "window-ridge": paintWindowRidge,
}

export function renderScene(id: SceneId): SceneBuffers {
  const paint = PAINTERS[id]
  const buf = createBuffers()
  paint(buf)
  return buf
}

export function sceneById(id: string): SceneDefinition | undefined {
  return SCENE_CATALOG.find((scene) => scene.id === id)
}
