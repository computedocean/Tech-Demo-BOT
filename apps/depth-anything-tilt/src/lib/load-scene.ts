import { assertBundledAssetUrl } from "./assets.ts"
import {
  estimateDepth,
  LOCAL_APPROXIMATION_LABEL,
  MAX_UPLOAD_EDGE,
  UploadRejected,
  validateUpload,
} from "./heuristic.ts"
import { FIXTURE_LABEL, type SceneDefinition } from "./scenes.ts"

export type PictureKind = "fixture" | "upload"

export type LoadedPicture = {
  key: string
  title: string
  kind: PictureKind
  label: string
  width: number
  height: number
  rgba: Uint8ClampedArray
  depth: Float32Array
}

async function bitmapToRgba(
  bitmap: ImageBitmap,
  maxEdge: number,
): Promise<{ width: number; height: number; rgba: Uint8ClampedArray }> {
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(2, Math.round(bitmap.width * scale))
  const height = Math.max(2, Math.round(bitmap.height * scale))
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new UploadRejected("This browser could not read the image.")
  context.drawImage(bitmap, 0, 0, width, height)
  const rgba = context.getImageData(0, 0, width, height).data
  bitmap.close()
  return { width, height, rgba }
}

async function decodeImageUrl(url: string) {
  assertBundledAssetUrl(url)
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not read ${url}`)
  const bitmap = await createImageBitmap(await response.blob())
  return bitmapToRgba(bitmap, Number.POSITIVE_INFINITY)
}

function rgbaToDepth(rgba: Uint8ClampedArray): Float32Array {
  const depth = new Float32Array(rgba.length / 4)
  for (let i = 0; i < depth.length; i++) depth[i] = (rgba[i * 4] ?? 0) / 255
  return depth
}

export async function loadFixture(scene: SceneDefinition): Promise<LoadedPicture> {
  const [color, depthImage] = await Promise.all([
    decodeImageUrl(scene.rgbUrl),
    decodeImageUrl(scene.depthUrl),
  ])
  if (color.width !== depthImage.width || color.height !== depthImage.height) {
    throw new Error(`${scene.title} depth map does not match the source image`)
  }
  return {
    key: scene.id,
    title: scene.title,
    kind: "fixture",
    label: FIXTURE_LABEL,
    width: color.width,
    height: color.height,
    rgba: color.rgba,
    depth: rgbaToDepth(depthImage.rgba),
  }
}

export async function loadUpload(file: File): Promise<LoadedPicture> {
  validateUpload(file)
  let decoded: { width: number; height: number; rgba: Uint8ClampedArray }
  try {
    const bitmap = await createImageBitmap(file)
    decoded = await bitmapToRgba(bitmap, MAX_UPLOAD_EDGE)
  } catch (error) {
    if (error instanceof UploadRejected) throw error
    throw new UploadRejected("Could not read that image. The current scene stays loaded.")
  }
  let depth: Float32Array
  try {
    depth = estimateDepth(decoded.rgba, decoded.width, decoded.height)
  } catch {
    throw new UploadRejected(
      "The local approximation failed. The current scene stays loaded.",
    )
  }
  return {
    key: `upload:${file.name}:${file.size}:${file.lastModified}`,
    title: file.name || "Local still",
    kind: "upload",
    label: LOCAL_APPROXIMATION_LABEL,
    width: decoded.width,
    height: decoded.height,
    rgba: decoded.rgba,
    depth,
  }
}
