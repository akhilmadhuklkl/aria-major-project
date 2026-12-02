import { devices, expect, test, type Page } from '@playwright/test'

test.use({ ...devices['Pixel 5'] })

async function expectNoPageOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    bodyWidth: document.body.scrollWidth,
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  }))

  expect(metrics.bodyWidth).toBeLessThanOrEqual(metrics.viewportWidth)
  expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth)
}

test('keeps primary navigation usable on a mobile viewport', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Agent workspace' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Open conversations' })).toBeVisible()
  await expectNoPageOverflow(page)

  await page.getByRole('button', { name: 'Customer chat' }).click()
  await expect(page.getByRole('heading', { name: 'Customer chat' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Customer support question' })).toBeVisible()
  await expectNoPageOverflow(page)

  await page.getByRole('button', { name: 'Knowledge base' }).click()
  await expect(page.getByRole('heading', { name: 'Business knowledge' })).toBeVisible()
  await expectNoPageOverflow(page)

  await page.getByRole('button', { name: 'Support analytics' }).click()
  await expect(page.getByRole('heading', { name: 'Support performance' })).toBeVisible()
  await expectNoPageOverflow(page)
})
