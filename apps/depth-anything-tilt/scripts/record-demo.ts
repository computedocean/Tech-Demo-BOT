import { chromium } from "playwright-core"

const base = process.env.SCREENSHOT_URL ?? "http://127.0.0.1:5173"

const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-angle=swiftshader",
    "--window-position=0,0",
    "--start-maximized",
  ],
})
const context = await browser.newContext({
  viewport: { width: 1680, height: 1000 },
})
const page = await context.newPage()
const session = await context.newCDPSession(page)
const { windowId } = await session.send("Browser.getWindowForTarget")
await session.send("Browser.setWindowBounds", {
  windowId,
  bounds: { left: 0, top: 0, width: 1920, height: 1200, windowState: "normal" },
})
const pause = (ms: number) => page.waitForTimeout(ms)

await page.bringToFront()
await page.goto(base, { waitUntil: "networkidle" })
await page.getByRole("heading", { name: "Depth tilt studio" }).waitFor()
await page.getByTestId("mesh-canvas").waitFor()
await page.getByTestId("depth-label").getByText("Precomputed fixture").waitFor()
const mesh = page.getByTestId("mesh-view")
const box = await mesh.boundingBox()
if (!box) throw new Error("mesh view has no box")
await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.45, { steps: 12 })
await pause(400)
await page.mouse.move(box.x + box.width * 0.82, box.y + box.height * 0.3, { steps: 18 })
await pause(700)

await page.getByTestId("scene-crate-quay").click()
await page.waitForFunction(
  () => document.querySelector("[data-testid=studio]")?.getAttribute("data-scene") === "crate-quay",
)
await pause(800)

await page.getByTestId("scene-ring-orchard").click()
await page.waitForFunction(
  () => document.querySelector("[data-testid=studio]")?.getAttribute("data-scene") === "ring-orchard",
)
await pause(700)

await page.getByTestId("palette-inferno").click()
await pause(700)
await page.getByTestId("compare-side").click()
await pause(900)

await page.getByTestId("nav-orbit").click()
const orbit = await mesh.boundingBox()
if (!orbit) throw new Error("mesh view has no box")
await page.mouse.move(orbit.x + orbit.width * 0.45, orbit.y + orbit.height * 0.55)
await page.mouse.down()
await page.mouse.move(orbit.x + orbit.width * 0.82, orbit.y + orbit.height * 0.22, { steps: 28 })
await pause(350)
await page.mouse.up()
await pause(900)

await page.getByTestId("nav-tilt").click()
await page.mouse.move(orbit.x + orbit.width * 0.25, orbit.y + orbit.height * 0.4, { steps: 14 })
await pause(500)

const strength = page.getByTestId("strength")
await strength.scrollIntoViewIfNeeded()
const strengthBox = await strength.boundingBox()
if (!strengthBox) throw new Error("strength slider has no box")
await page.mouse.click(
  strengthBox.x + strengthBox.width * 0.9,
  strengthBox.y + strengthBox.height / 2,
)
await pause(600)

const focusThumb = page.locator('[data-testid="focus"] [data-slot="slider-thumb"]')
await focusThumb.scrollIntoViewIfNeeded()
const focusBox = await focusThumb.boundingBox()
if (!focusBox) throw new Error("focus thumb has no box")
await page.mouse.move(focusBox.x + focusBox.width / 2, focusBox.y + focusBox.height / 2)
await page.mouse.down()
await page.mouse.move(focusBox.x - 160, focusBox.y + focusBox.height / 2, { steps: 16 })
await page.mouse.up()
await pause(700)

await page.getByTestId("wireframe").click()
await pause(800)

await page.getByTestId("scene-window-ridge").click()
await page.waitForFunction(
  () => document.querySelector("[data-testid=studio]")?.getAttribute("data-scene") === "window-ridge",
)
await pause(800)

await page.getByTestId("upload-input").setInputFiles(
  new URL("./fixtures/heuristic-sample.png", import.meta.url).pathname,
)
await page.getByTestId("depth-label").getByText("Local approximation").waitFor()
await page.getByTestId("provenance").getByText("not Depth Anything V2").waitFor()
await pause(1200)

await context.close()
await browser.close()
console.log("demo finished")
