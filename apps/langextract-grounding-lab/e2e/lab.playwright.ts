import { expect, test } from '@playwright/test'

test('shows grounded spans, the entity sidebar, and export', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('mode-badge')).toHaveText('Offline / Mock')
  await expect(page.getByTestId('result-path')).toHaveText('Bundled fixture')
  await expect(page.getByTestId('prompt')).toBeVisible()
  await expect(page.getByTestId('export-jsonl')).toBeEnabled()
  await expect(page.getByTestId('footer')).toContainText('not an officially supported Google product')
  await expect(page.getByTestId('footer')).toContainText('Apache-2.0')

  const source = page.getByTestId('grounded-source')
  await expect(source.getByTestId('span').filter({ hasText: '4 March 2026' })).toBeVisible()
  await expect(source.getByTestId('span').filter({ hasText: 'Priya Shah' })).toBeVisible()
  await expect(source.getByTestId('span').filter({ hasText: 'send the vendor quote' })).toBeVisible()
  await expect(source.getByTestId('span').filter({ hasText: 'Northwind Logistics' })).toBeVisible()

  const sidebar = page.getByTestId('entity-list')
  await expect(sidebar).toContainText('Priya Shah')
  await expect(sidebar).toContainText('reschedule the crane')
  await expect(sidebar.locator('[data-highlightable="false"]')).toContainText('char_interval null')
  await expect(source).not.toContainText('reschedule the crane')

  await page.getByTestId('entity-row').filter({ hasText: 'Priya Shah' }).click()
  await expect(page.locator('#span-for-1')).toContainText('Priya Shah')

  await page.screenshot({ path: 'docs/screenshot.png' })

  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('export-jsonl').click()
  const download = await downloadPromise
  const body = await download.createReadStream().then(async (stream) => {
    const chunks: Buffer[] = []
    for await (const chunk of stream) chunks.push(Buffer.from(chunk))
    return Buffer.concat(chunks).toString('utf8')
  })
  const lines = body.trim().split('\n')
  expect(lines).toHaveLength(1)
  const parsed = JSON.parse(lines[0]!) as { extractions: { extraction_text: string; char_interval: { start_pos: number; end_pos: number } | null }[]; text: string }
  expect(body.includes('token_interval')).toBe(false)
  const priya = parsed.extractions.find((extraction) => extraction.extraction_text === 'Priya Shah')
  expect(priya?.char_interval).toBeTruthy()
  expect(parsed.text.slice(priya!.char_interval!.start_pos, priya!.char_interval!.end_pos)).toBe('Priya Shah')
  const missed = parsed.extractions.find((extraction) => extraction.extraction_text === 'reschedule the crane')
  expect(missed?.char_interval).toBeNull()
})

test('narrow viewport keeps the samples reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/')
  const overflows = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(overflows).toBe(false)
  await expect(page.getByTestId('sample-clinical-note')).toBeVisible()
  await expect(page.getByTestId('mode-badge')).toHaveText('Offline / Mock')
})
