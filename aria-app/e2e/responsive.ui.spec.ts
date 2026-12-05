import { expect, test } from '@playwright/test'

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'mobile', width: 390, height: 844 },
]

const views = [
  { label: 'Agent workspace', heading: 'Agent workspace' },
  { label: 'Customer chat', heading: 'Customer chat' },
  { label: 'Knowledge base', heading: 'Knowledge base' },
  { label: 'Support analytics', heading: 'Support analytics' },
]

test.describe('ARIA responsive UI coverage', () => {
  test('keeps primary screens usable without horizontal overflow', async ({ page }) => {
    await page.route('**/api/**', async (route) => route.abort())

    for (const viewport of viewports) {
      await test.step(`${viewport.name} viewport`, async () => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height })
        await page.goto('/')

        for (const view of views) {
          await page.getByRole('button', { name: view.label }).first().click()
          await expect(page.getByRole('heading', { name: view.heading })).toBeVisible()

          const layout = await page.evaluate(() => ({
            documentWidth: document.documentElement.scrollWidth,
            viewportWidth: window.innerWidth,
          }))
          expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth + 1)
        }
      })
    }
  })
})
