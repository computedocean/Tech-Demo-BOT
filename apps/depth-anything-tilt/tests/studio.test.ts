import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { spawnSync } from "node:child_process"
import { ALLOWED_PAGE_URLS, assertBundledAssetUrl } from "../src/lib/assets.ts"
import { colorizeDepth, PALETTES, samplePalette } from "../src/lib/colormaps.ts"
import { compositeCompare, describeCompare } from "../src/lib/compare.ts"
import {
  assertDecodeBudget,
  estimateDepth,
  LOCAL_APPROXIMATION_LABEL,
  MAX_UPLOAD_EDGE,
  validateUpload,
} from "../src/lib/heuristic.ts"
import { fitWithinEdge, readImageSize, readOrientedImageSize } from "../src/lib/image-size.ts"
import { isCurrentPictureRequest, openPictureRequest } from "../src/lib/picture-request.ts"
import {
  FIXTURE_LABEL,
  renderScene,
  SCENE_CATALOG,
  SCENE_HEIGHT,
  SCENE_WIDTH,
} from "../src/lib/scenes.ts"
import { DEFAULT_VIEW_CONFIG, updateViewConfig } from "../src/lib/view-config.ts"
import { decodePng } from "../scripts/png.ts"

const root = join(import.meta.dir, "..")

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

describe("bundled scenes", () => {
  test("ships 3 to 4 original scenes with matching scalar depth", () => {
    expect(SCENE_CATALOG.length).toBeGreaterThanOrEqual(3)
    expect(SCENE_CATALOG.length).toBeLessThanOrEqual(4)
    const ids = new Set<string>()
    for (const scene of SCENE_CATALOG) {
      expect(ids.has(scene.id)).toBe(false)
      ids.add(scene.id)
      expect(scene.rgbUrl).toMatch(/^\/scenes\/[a-z0-9-]+\.png$/)
      expect(scene.depthUrl).toMatch(/^\/scenes\/[a-z0-9-]+-depth\.png$/)
      expect(scene.rgbUrl).not.toBe(scene.depthUrl)
      assertBundledAssetUrl(scene.rgbUrl)
      assertBundledAssetUrl(scene.depthUrl)

      const rendered = renderScene(scene.id)
      expect(rendered.width).toBe(SCENE_WIDTH)
      expect(rendered.height).toBe(SCENE_HEIGHT)
      expect(rendered.rgb.length).toBe(SCENE_WIDTH * SCENE_HEIGHT * 3)
      expect(rendered.depth.length).toBe(SCENE_WIDTH * SCENE_HEIGHT)

      const color = decodePng(readFileSync(join(root, "public", scene.rgbUrl)))
      const depth = decodePng(readFileSync(join(root, "public", scene.depthUrl)))
      expect(color.channels).toBe(3)
      expect(depth.channels).toBe(1)
      expect(color.width).toBe(depth.width)
      expect(color.height).toBe(depth.height)
      expect(color.width).toBe(rendered.width)
      expect(color.height).toBe(rendered.height)
      expect(sameBytes(color.data, rendered.rgb)).toBe(true)
      expect(sameBytes(depth.data, rendered.depth)).toBe(true)
      expect(new Set(depth.data).size).toBeGreaterThan(4)
      expect(FIXTURE_LABEL.toLowerCase()).toContain("precomputed fixture")
      expect(FIXTURE_LABEL).toContain("not an official Depth Anything V2 output")
    }
  })
})

describe("colormaps and compare", () => {
  test("grayscale, Spectral_r, inferno, and turbo colorize a ramp", () => {
    const depth = Float32Array.from([0, 0.25, 0.5, 0.75, 1])
    for (const palette of PALETTES) {
      const image = colorizeDepth(depth, depth.length, 1, palette)
      expect(image.length).toBe(depth.length * 4)
      expect(image[3]).toBe(255)
    }
    const gray = colorizeDepth(depth, depth.length, 1, "grayscale")
    expect(gray[0]).toBe(gray[1])
    expect(gray[1]).toBe(gray[2])
    expect(gray[0]).toBe(0)
    expect(gray[16]).toBe(255)

    const low = samplePalette("spectral_r", 0)
    const high = samplePalette("spectral_r", 1)
    expect(low[2]).toBeGreaterThan(low[0])
    expect(high[0]).toBeGreaterThan(high[2])

    const infernoLow = samplePalette("inferno", 0)
    const infernoHigh = samplePalette("inferno", 1)
    const sum = (rgb: [number, number, number]) => rgb[0] + rgb[1] + rgb[2]
    expect(sum(infernoLow)).toBeLessThan(40)
    expect(infernoHigh[0]).toBeGreaterThan(200)
    expect(infernoHigh[1]).toBeGreaterThan(180)

    const turboLow = samplePalette("turbo", 0)
    const turboHigh = samplePalette("turbo", 1)
    expect(turboLow[2]).toBeGreaterThan(turboLow[0])
    expect(turboHigh[0]).toBeGreaterThan(turboHigh[2])
  })

  test("split wipe and side-by-side layouts", () => {
    const width = 4
    const height = 1
    const rgba = Uint8ClampedArray.from([
      255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255,
    ])
    const depthColor = Uint8ClampedArray.from([
      0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255,
    ])
    const splitLayout = describeCompare("split", width, height, 0.5)
    expect(splitLayout.outputWidth).toBe(width)
    const split = compositeCompare(rgba, depthColor, width, height, "split", 0.5)
    expect(split.width).toBe(splitLayout.outputWidth)
    expect(split.pixels[0]).toBe(255)
    expect(split.pixels[2]).toBe(0)
    expect(split.pixels[8]).toBe(0)
    expect(split.pixels[10]).toBe(255)

    const sideLayout = describeCompare("side-by-side", width, height, 0.5)
    expect(sideLayout.outputWidth).toBe(width * 2)
    const side = compositeCompare(rgba, depthColor, width, height, "side-by-side", 0.5)
    expect(side.width).toBe(width * 2)
    expect(side.height).toBe(height)
    expect(side.pixels[0]).toBe(255)
    expect(side.pixels[16]).toBe(0)
    expect(side.pixels[18]).toBe(255)
  })
})

describe("view config", () => {
  test("updates strength, focus plane, and subdivisions without mutating the previous config", () => {
    const next = updateViewConfig(DEFAULT_VIEW_CONFIG, {
      displacementStrength: 0.9,
      focusPlane: 0.2,
      subdivisions: 32,
      wireframe: true,
    })
    expect(next.displacementStrength).toBe(0.9)
    expect(next.focusPlane).toBe(0.2)
    expect(next.subdivisions).toBe(32)
    expect(next.wireframe).toBe(true)
    expect(DEFAULT_VIEW_CONFIG.displacementStrength).toBe(0.7)
    expect(DEFAULT_VIEW_CONFIG.focusPlane).toBe(0.42)
    expect(DEFAULT_VIEW_CONFIG.subdivisions).toBe(56)
    expect(DEFAULT_VIEW_CONFIG.wireframe).toBe(false)

    const clamped = updateViewConfig(next, {
      displacementStrength: 4,
      focusPlane: -1,
      subdivisions: 3,
    })
    expect(clamped.displacementStrength).toBe(1.4)
    expect(clamped.focusPlane).toBe(0)
    expect(clamped.subdivisions).toBe(8)
  })
})

describe("local depth approximation", () => {
  test("returns a same-sized map and does not touch the network", () => {
    const width = 8
    const height = 8
    const rgba = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4
        const value = y > 4 ? 255 : 10
        rgba[offset] = value
        rgba[offset + 1] = value
        rgba[offset + 2] = value
        rgba[offset + 3] = 255
      }
    }
    let fetched = false
    const original = globalThis.fetch
    globalThis.fetch = (() => {
      fetched = true
      throw new Error("network")
    }) as typeof fetch
    try {
      const depth = estimateDepth(rgba, width, height)
      expect(fetched).toBe(false)
      expect(depth).toBeInstanceOf(Float32Array)
      expect(depth.length).toBe(width * height)
      let top = 0
      let bottom = 0
      for (let x = 0; x < width; x++) {
        top += depth[x] ?? 0
        bottom += depth[(height - 1) * width + x] ?? 0
      }
      expect(bottom / width).toBeGreaterThan(top / width)
      for (const value of depth) {
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(1)
      }
    } finally {
      globalThis.fetch = original
    }
    expect(LOCAL_APPROXIMATION_LABEL).toContain("Local approximation")
    expect(LOCAL_APPROXIMATION_LABEL).toContain("not Depth Anything V2")
    expect(() => validateUpload({ size: 2_000_000, type: "image/png" })).toThrow(/1\.5 MB/)
    expect(() => estimateDepth(rgba, width, height - 1)).toThrow()
  })

  test("reads canvas size from headers and rejects a huge canvas before decode", () => {
    const fixture = readFileSync(join(root, "public/scenes/lantern-terrace.png"))
    expect(readImageSize(fixture)).toEqual({ width: SCENE_WIDTH, height: SCENE_HEIGHT })
    assertDecodeBudget(SCENE_WIDTH, SCENE_HEIGHT)

    const jpeg = Uint8Array.of(
      0xff, 0xd8,
      0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
      0xff, 0xc0, 0x00, 0x0b, 0x08,
      0x01, 0x90, 0x02, 0x80,
      0x01, 0x01, 0x11, 0x00,
      0xff, 0xd9,
    )
    expect(readImageSize(jpeg)).toEqual({ width: 640, height: 400 })
    expect(readOrientedImageSize(jpeg)).toEqual({ width: 640, height: 400 })
    expect(readOrientedImageSize(jpegWithOrientation(640, 400, 6, "II"))).toEqual({
      width: 400,
      height: 640,
    })
    expect(readOrientedImageSize(jpegWithOrientation(640, 400, 8, "MM"))).toEqual({
      width: 400,
      height: 640,
    })
    expect(readOrientedImageSize(jpegWithOrientation(640, 400, 3, "II"))).toEqual({
      width: 640,
      height: 400,
    })
    expect(fitWithinEdge(3000, 4000, MAX_UPLOAD_EDGE)).toEqual({ width: 720, height: 960 })
    expect(fitWithinEdge(2000, 1000, MAX_UPLOAD_EDGE)).toEqual({ width: 960, height: 480 })
    expect(fitWithinEdge(320, 180, MAX_UPLOAD_EDGE)).toEqual({ width: 320, height: 180 })

    const webp = new Uint8Array(30)
    webp.set([0x52, 0x49, 0x46, 0x46], 0)
    webp.set([0x57, 0x45, 0x42, 0x50], 8)
    webp.set([0x56, 0x50, 0x38, 0x58], 12)
    webp[24] = 0x07
    webp[25] = 0x00
    webp[26] = 0x00
    webp[27] = 0x03
    expect(readImageSize(webp)).toEqual({ width: 8, height: 4 })

    const huge = new Uint8Array(24)
    huge.set(fixture.subarray(0, 16))
    const view = new DataView(huge.buffer)
    view.setUint32(16, 20_000)
    view.setUint32(20, 20_000)
    expect(readImageSize(huge)).toEqual({ width: 20_000, height: 20_000 })
    expect(() => assertDecodeBudget(20_000, 20_000)).toThrow(/cannot be decoded locally/)
    expect(() => assertDecodeBudget(8_000, 8_000)).toThrow(/cannot be decoded locally/)
    expect(() => assertDecodeBudget(1, 1)).toThrow(/cannot be decoded locally/)

    const loader = readFileSync(join(root, "src/lib/load-scene.ts"), "utf8")
    const headerCheck = loader.indexOf("readOrientedImageSize")
    const decodeCall = loader.indexOf("createImageBitmap(file")
    expect(headerCheck).toBeGreaterThan(-1)
    expect(decodeCall).toBeGreaterThan(headerCheck)
    expect(loader).toContain("assertDecodeBudget(header.width, header.height)")
    expect(loader).toContain('imageOrientation: "from-image"')
    expect(loader).toContain("resizeWidth: fitted.width")
  })
})

describe("picture requests", () => {
  test("only the latest scene or upload request may replace the picture", () => {
    const gate = { current: 0 }
    const initial = openPictureRequest(gate)
    const firstPick = openPictureRequest(gate)
    const laterPick = openPictureRequest(gate)
    expect(isCurrentPictureRequest(gate, initial)).toBe(false)
    expect(isCurrentPictureRequest(gate, firstPick)).toBe(false)
    expect(isCurrentPictureRequest(gate, laterPick)).toBe(true)

    const studio = readFileSync(join(root, "src/components/studio.tsx"), "utf8")
    expect(studio).toContain("openPictureRequest(requests.current)")
    expect(studio).toContain("isCurrentPictureRequest(requests.current, requestId)")
    const selectStart = studio.indexOf("async function selectScene")
    const uploadStart = studio.indexOf("async function onUpload")
    expect(studio.indexOf("setPicture(next)", selectStart)).toBeGreaterThan(
      studio.indexOf("isCurrentPictureRequest", selectStart),
    )
    expect(studio.indexOf("setPicture(next)", uploadStart)).toBeGreaterThan(
      studio.indexOf("isCurrentPictureRequest", uploadStart),
    )
  })
})

describe("offline client", () => {
  test("source has no secrets, VITE keys, model fetches, or remote images", () => {
    const files = walk(join(root, "src"))
      .concat([join(root, "index.html"), ...walk(join(root, "public"))])
      .filter(isTextSource)
    const banned = [
      /VITE_/,
      /import\.meta\.env/,
      /process\.env/,
      /huggingface/i,
      /onnxruntime/i,
      /\.onnx\b/i,
      /\.pth\b/,
      /depth_anything_v2/i,
      /api[_-]?key/i,
      /parallax/i,
    ]
    for (const file of files) {
      const text = readFileSync(file, "utf8")
      for (const pattern of banned) {
        expect(pattern.test(text), `${relative(root, file)} matches ${pattern}`).toBe(false)
      }
      const urls = text.match(/https?:\/\/[^\s"'`)>]+/g) ?? []
      for (const url of urls) {
        const trimmed = url.replace(/[.,]$/, "")
        if (trimmed === "http://www.w3.org/2000/svg") continue
        expect(ALLOWED_PAGE_URLS as readonly string[]).toContain(trimmed)
      }
    }
    const fetches = walk(join(root, "src")).filter((file) =>
      readFileSync(file, "utf8").includes("fetch("),
    )
    expect(fetches.map((file) => relative(root, file))).toEqual(["src/lib/load-scene.ts"])
    const loader = readFileSync(join(root, "src/lib/load-scene.ts"), "utf8")
    expect(loader).toContain("assertBundledAssetUrl(url)")
    expect(loader).toContain("fetch(url)")
    expect(loader).toContain("LOCAL_APPROXIMATION_LABEL")
    expect(() => assertBundledAssetUrl("https://example.com/photo.png")).toThrow()
    const studio = readFileSync(join(root, "src/components/studio.tsx"), "utf8")
    expect(studio).toContain("picture.label")
    expect(studio).toContain("Local approximation")
  })

  test("the production bundle does not ship keys or model checkpoints", () => {
    const built = spawnSync("bun", ["run", "build"], {
      cwd: root,
      encoding: "utf8",
    })
    expect(built.status, built.stderr || built.stdout).toBe(0)
    const distFiles = walk(join(root, "dist")).filter((file) =>
      /\.(js|css|html|svg)$/.test(file),
    )
    expect(distFiles.length).toBeGreaterThan(0)
    const banned = [/VITE_[A-Z0-9_]*KEY/, /VITE_[A-Z0-9_]*TOKEN/, /VITE_[A-Z0-9_]*SECRET/, /huggingface/i, /onnxruntime/i, /\.onnx\b/i, /\.pth\b/, /depth_anything_v2/i]
    for (const file of distFiles) {
      const text = readFileSync(file, "utf8")
      for (const pattern of banned) {
        expect(pattern.test(text), `${relative(root, file)} matches ${pattern}`).toBe(false)
      }
    }
  })
})

function jpegWithOrientation(
  width: number,
  height: number,
  orientation: number,
  endian: "II" | "MM",
): Uint8Array {
  const little = endian === "II"
  const tiff = new Uint8Array(26)
  tiff[0] = endian.charCodeAt(0)
  tiff[1] = endian.charCodeAt(1)
  if (little) tiff[2] = 42
  else tiff[3] = 42
  if (little) tiff[4] = 8
  else tiff[7] = 8
  if (little) tiff[8] = 1
  else tiff[9] = 1
  const entry = 10
  if (little) {
    tiff[entry] = 0x12
    tiff[entry + 1] = 0x01
    tiff[entry + 2] = 3
    tiff[entry + 4] = 1
    tiff[entry + 8] = orientation
  } else {
    tiff[entry] = 0x01
    tiff[entry + 1] = 0x12
    tiff[entry + 3] = 3
    tiff[entry + 7] = 1
    tiff[entry + 9] = orientation
  }
  const payload = new Uint8Array(6 + tiff.length)
  payload.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00])
  payload.set(tiff, 6)
  const segment = new Uint8Array(4 + payload.length)
  segment[0] = 0xff
  segment[1] = 0xe1
  segment[2] = (payload.length + 2) >> 8
  segment[3] = (payload.length + 2) & 0xff
  segment.set(payload, 4)
  const sof = Uint8Array.of(
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
  )
  const out = new Uint8Array(2 + segment.length + sof.length + 2)
  out[0] = 0xff
  out[1] = 0xd8
  out.set(segment, 2)
  out.set(sof, 2 + segment.length)
  out[out.length - 2] = 0xff
  out[out.length - 1] = 0xd9
  return out
}

function isTextSource(file: string): boolean {
  return /\.(ts|tsx|css|html|svg|txt|md|json)$/.test(file)
}

function walk(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist") continue
    const path = join(dir, entry)
    const stat = statSync(path)
    if (stat.isDirectory()) out.push(...walk(path))
    else out.push(path)
  }
  return out
}
