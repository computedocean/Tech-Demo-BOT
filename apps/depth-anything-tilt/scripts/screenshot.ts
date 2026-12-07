import { mkdirSync } from "node:fs"
import { chromium } from "playwright-core"

const base = process.env.SCREENSHOT_URL ?? "http://127.0.0.1:5173"
const outDir = process.env.SCREENSHOT_DIR ?? "out"
mkdirSync(outDir, { recursive: true })

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=swiftshader"],
})
const page = await browser.newPage({
  viewport: { width: 1440, height: 1100 },
  deviceScaleFactor: 1,
})

await page.goto(base, { waitUntil: "networkidle" })
await page.getByRole("heading", { name: "Depth tilt studio" }).waitFor()
await page.getByTestId("inspector-canvas").waitFor()
await page.getByTestId("mesh-canvas").waitFor()
await page.getByTestId("depth-label").getByText("Precomputed fixture").waitFor()
await page.getByTestId("provenance").getByText("Precomputed fixture").waitFor()
const mesh = page.getByTestId("mesh-view")
const box = await mesh.boundingBox()
if (!box) throw new Error("mesh view has no box")
await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.38)
await page.waitForTimeout(500)
await page.screenshot({ path: `${outDir}/depth-tilt-studio.png` })
await browser.close()
console.log(`screenshot written to ${outDir}`)
