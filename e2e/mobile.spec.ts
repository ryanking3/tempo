import { expect, test } from '@playwright/test'

test('phone layout: bottom tabs and a list/timeline switch', async ({ page }) => {
  await page.goto('/')
  const input = page.getByLabel('Quick capture')
  await input.fill('Gym at 18:00 1h #personal')
  await input.press('Enter')
  await expect(page.getByTestId('task-row')).toContainText('Gym')

  await expect(page.getByTestId('timeline')).toBeHidden()
  await page.getByRole('tab', { name: 'timeline' }).click()
  await expect(page.getByTestId('block')).toContainText('18:00–19:00')

  await page.getByRole('button', { name: 'Inbox' }).click()
  await expect(page.getByText('Inbox zero.')).toBeVisible()
})

test('the phone timeline opens scrolled to the current time', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 28, 15, 0))
  await page.goto('/')
  await page.getByRole('tab', { name: 'timeline' }).click()
  await expect
    .poll(() => page.getByTestId('timeline').evaluate((el) => el.scrollTop))
    .toBeGreaterThan(500)
})
