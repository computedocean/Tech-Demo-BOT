import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { exampleAssets } from "./example.ts"

const root = fileURLToPath(new URL("../..", import.meta.url))

function fileURLToPath(url: URL): string {
  return decodeURIComponent(url.pathname)
}

function filesUnder(dir: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (entry === "node_modules" || entry === "dist" || entry === "test-results") continue
    const stat = statSync(path)
    if (stat.isDirectory()) found.push(...filesUnder(path))
    else if (!entry.endsWith(".test.ts")) found.push(path)
  }
  return found
}

describe("offline default", () => {
  test("the example dataset is synthetic and does not call the network", () => {
    const assets = exampleAssets()
    expect(assets.length).toBeGreaterThan(0)
    for (const asset of assets) expect(asset.host.endsWith(".example.test")).toBe(true)
    const example = readFileSync(join(root, "src/domain/example.ts"), "utf8")
    expect(example).not.toContain("fetch(")
    expect(example).not.toContain("tls.connect")
    expect(example).not.toContain("qubitac.com")
    const app = readFileSync(join(root, "src/App.tsx"), "utf8")
    expect(app).not.toContain("fetch(")
    expect(app).toContain("Example data — not a live scan.")
  })

  test("no secrets and no VITE_ keys are wired into the app", () => {
    const paths = [
      ...filesUnder(join(root, "src")),
      ...filesUnder(join(root, "server")),
      join(root, "index.html"),
      join(root, "package.json"),
      join(root, "vite.config.ts"),
    ]
    for (const path of paths) {
      const text = readFileSync(path, "utf8")
      expect(text).not.toContain("VITE_")
      expect(text).not.toContain("import.meta.env")
      expect(text).not.toContain("BEGIN PRIVATE KEY")
      expect(text).not.toContain("qubitac.com")
      expect(text).not.toMatch(/AKIA[0-9A-Z]{16}/)
    }
    const scan = readFileSync(join(root, "src/components/scan-panel.tsx"), "utf8")
    expect(scan).toContain('fetch("/api/scan"')
    expect(scan).not.toContain("https://")
  })
})
