import { expect, test } from '@playwright/test'

test('on a phone the dial turns by touch and the timer runs from the bar', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 10, 0) })
  await page.goto('/')
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(page.getByLabel('Minutes')).toHaveValue('25')

  // The whole sheet, Start included, fits on the screen.
  const startButton = page.getByRole('button', { name: /^Start/ })
  await expect(startButton).toBeInViewport({ ratio: 1 })

  // A tap on the ring at nine o'clock sets three quarters of an hour.
  const dial = page.getByRole('slider', { name: 'Timer length' })
  const box = (await dial.boundingBox())!
  await page.touchscreen.tap(box.x + box.width * 0.1, box.y + box.height / 2)
  await expect(page.getByLabel('Minutes')).toHaveValue('45')

  await startButton.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  const bar = page.getByTestId('focus-bar')
  await expect(bar.getByRole('timer')).toHaveText(/^4(5:00|4:5\d)$/)
  await expect(bar.getByRole('button', { name: 'Stop' })).toBeInViewport({ ratio: 1 })
  await bar.getByRole('button', { name: 'Stop' }).click()
  await expect(bar).toHaveCount(0)
})
