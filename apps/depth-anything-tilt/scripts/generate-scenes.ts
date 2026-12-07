import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { SCENE_CATALOG, renderScene, renderUploadSample } from "../src/lib/scenes.ts"
import { encodePng } from "./png.ts"

const root = dirname(fileURLToPath(import.meta.url))
const sceneDir = join(root, "../public/scenes")
const fixtureDir = join(root, "fixtures")
mkdirSync(sceneDir, { recursive: true })
mkdirSync(fixtureDir, { recursive: true })

for (const scene of SCENE_CATALOG) {
  const rendered = renderScene(scene.id)
  writeFileSync(
    join(sceneDir, `${scene.id}.png`),
    encodePng(rendered.width, rendered.height, 3, rendered.rgb),
  )
  writeFileSync(
    join(sceneDir, `${scene.id}-depth.png`),
    encodePng(rendered.width, rendered.height, 1, rendered.depth),
  )
  console.log(`${scene.id} ${rendered.width}x${rendered.height}`)
}

const sample = renderUploadSample()
writeFileSync(
  join(fixtureDir, "heuristic-sample.png"),
  encodePng(sample.width, sample.height, 3, sample.rgb),
)

writeFileSync(
  join(sceneDir, "SOURCE.txt"),
  [
    "These PNG fixtures are original illustrations rendered by scripts/generate-scenes.ts.",
    "Each pair is one RGB image and one single-channel depth map of the same resolution.",
    "In the depth PNG, 0 is far and 255 is near. The values are a precomputed relative-depth fixture authored with the picture.",
    "They are not outputs of Depth Anything V2, and they are not official example photos.",
    "Do not replace them with downloaded checkpoints or hotlinked images.",
    "",
  ].join("\n"),
)

console.log("upload sample", sample.width, sample.height)
