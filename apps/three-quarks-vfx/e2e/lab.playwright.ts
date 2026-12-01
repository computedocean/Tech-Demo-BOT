import { expect, test } from '@playwright/test'
import { mkdirSync } from 'node:fs'

test('shows presets, controls, and a live particle stage', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Particle Lab' })).toBeVisible()
  await expect(page.getByTestId('preset-picker')).toBeVisible()
  await expect(page.getByTestId('preset-sparks')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('preset-trails')).toBeVisible()
  await expect(page.getByTestId('preset-embers')).toBeVisible()
  await expect(page.getByTestId('preset-magic-burst')).toBeVisible()
  await expect(page.getByTestId('footer-disclaimer')).toContainText('independent demo')
  await expect(page.getByTestId('footer-disclaimer')).toContainText('not affiliated')
  await expect(page.getByTestId('footer-disclaimer')).toContainText('fully offline')
  await expect(page.getByTestId('offline-badge')).toHaveText('WebGL', { timeout: 20_000 })
  await expect(page.getByTestId('stage').locator('canvas')).toBeVisible()

  await page.getByTestId('preset-trails').click()
  await expect(page.getByTestId('render-mode-badge')).toHaveText('Trail')
  await page.getByTestId('preset-embers').click()
  await expect(page.getByTestId('shape-badge')).toHaveText('cone')
  await page.getByTestId('preset-magic-burst').click()
  await expect(page.getByTestId('shape-badge')).toHaveText('sphere')
  await expect(page.getByTestId('slider-burst')).toBeVisible()
  await page.getByTestId('preset-sparks').click()
  await expect(page.getByTestId('render-mode-badge')).toHaveText('BillBoard')

  const emission = page.getByTestId('slider-emission').getByRole('slider')
  await emission.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('emission-value')).toContainText('58')

  const color = page.getByTestId('slider-color').getByRole('slider')
  await color.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('color-value')).not.toHaveText('38')

  const size = page.getByTestId('slider-size').getByRole('slider')
  await size.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('size-value')).not.toHaveText('0.11')

  const lifetime = page.getByTestId('slider-lifetime').getByRole('slider')
  await lifetime.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('lifetime-value')).not.toHaveText('0.55')

  const canvas = page.getByTestId('stage').locator('canvas')
  const box = await canvas.boundingBox()
  if (!box) throw new Error('stage canvas has no box')
  const startX = box.x + box.width / 2
  const startY = box.y + box.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + 180, startY + 40, { steps: 20 })
  await page.mouse.up()
  await page.waitForTimeout(400)

  const download = page.waitForEvent('download')
  await page.getByTestId('screenshot').click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.png$/)
  await expect(page.getByTestId('capture-status')).toContainText('.png')

  await page.waitForTimeout(900)
  mkdirSync('docs', { recursive: true })
  await page.screenshot({ path: 'docs/screenshot.png', fullPage: true })
  expect(pageErrors).toEqual([])
})
