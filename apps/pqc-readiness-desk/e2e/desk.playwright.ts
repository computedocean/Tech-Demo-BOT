import { expect, test } from "@playwright/test"

test("shows the example dataset, ratings, and an export", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByTestId("example-banner")).toHaveText("Example data — not a live scan.")
  await expect(page.getByTestId("asset-hybrid.example.test")).toHaveAttribute("data-rating", "hybrid-ready")
  await expect(page.getByTestId("asset-pq-safe.example.test")).toHaveAttribute("data-rating", "pq-safe")
  await expect(page.getByTestId("asset-unread.example.test")).toHaveAttribute("data-rating", "unknown")
  await expect(page.getByTestId("asset-legacy.example.test")).toHaveAttribute("data-rating", "quantum-vulnerable")
  await expect(page.getByTestId("asset-app.example.test")).toHaveAttribute("data-rating", "quantum-vulnerable")
  await expect(page.getByTestId("reasons")).toContainText("does not guess")
  await expect(page.getByRole("link", { name: "AC-Scanner" })).toHaveAttribute(
    "href",
    "https://github.com/qubitac/AC-Scanner",
  )
  await expect(page.getByRole("button", { name: "Probe port 443" })).toBeDisabled()
  await page.screenshot({ path: "docs/screenshot.png", fullPage: true })

  await page.getByTestId("asset-hybrid.example.test").click()
  await expect(page.getByTestId("reasons")).toContainText("does not call that PQ-safe")
  await page.getByRole("button", { name: "Export crypto-bom.json" }).click()
  await expect(page.getByTestId("export-status")).toHaveText("Exported crypto-bom.json")

  await page.getByRole("button", { name: "Load sample import" }).click()
  await expect(page.getByTestId("import-banner")).toBeVisible()
  await expect(page.getByTestId("asset-plain.example.test")).toHaveAttribute("data-rating", "no-tls")
  await expect(page.getByTestId("asset-edge.example.test")).toHaveAttribute("data-rating", "hybrid-ready")
})
