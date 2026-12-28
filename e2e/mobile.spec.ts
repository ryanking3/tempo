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

test('on a phone, tasks without a time can be added from the timeline tab, and nothing overflows', async ({ page }) => {
  await page.goto('/')
  const input = page.getByLabel('Quick capture')
  for (const t of ['Review pull requests 45m', 'A task with quite a long title to check for overflow']) {
    await input.fill(t)
    await input.press('Enter')
  }
  await page.getByRole('tab', { name: 'timeline' }).click()
  const strip = page.getByLabel('Not on the timeline')
  await strip.getByRole('button', { name: 'Review pull requests' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByTestId('block')).toContainText('Review pull requests')
  await expect(strip.getByRole('button')).toHaveCount(1)

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBe(0)
  const box = (await page.getByTestId('timeline').boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
})

test('each screen opens at the top', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('heading', { name: 'Install' }).scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Habits' }).click()
  await expect(page.getByRole('heading', { name: 'Habits & routines' })).toBeInViewport()
})

test('on a phone the week is a third tab and its columns scroll sideways', async ({ page }) => {
  await page.goto('/')
  const input = page.getByLabel('Quick capture')
  await input.fill('Gym')
  await input.press('Enter')
  await page.getByRole('tab', { name: 'Week' }).click()
  await expect(page.getByTestId('week-day')).toHaveCount(7)
  await expect(page.getByTestId('week-task')).toHaveText(['Gym'])
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBe(0)
  await page.getByRole('tab', { name: 'List' }).click()
  await expect(page.getByTestId('task-row')).toContainText('Gym')
})

test('on a phone a note opens over the list and Back returns to it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Notes', exact: true }).click()
  await page.getByRole('button', { name: 'New note' }).click()
  await page.getByLabel('Note', { exact: true }).fill('Shopping\nbread and a very long line of other things to buy this week before the trip')
  await expect(page.getByTestId('note-list')).toBeHidden()
  await page.getByRole('button', { name: 'Back to notes' }).click()
  await expect(page.getByTestId('note-item')).toContainText('Shopping')
  const box = (await page.getByTestId('note-list').boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  await expect(page.getByLabel('Note', { exact: true })).toHaveCount(0)
})
