import { expect, test, type Page } from '@playwright/test'

const capture = async (page: Page, text: string) => {
  const input = page.getByLabel('Quick capture')
  await input.fill(text)
  await input.press('Enter')
  await expect(input).toHaveValue('')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

test('seeds the default areas', async ({ page }) => {
  const filter = page.getByLabel('Area filter')
  await expect(filter.getByRole('button')).toHaveText(['All', 'Work', 'Personal'])
})

test('captures a task with a time onto the timeline', async ({ page }) => {
  const input = page.getByLabel('Quick capture')
  await input.fill('Write report at 10:00 1h #work p1')
  await expect(page.getByTestId('capture-preview')).toContainText('Work')
  await expect(page.getByTestId('capture-preview')).toContainText('at 10:00')
  await input.press('Enter')

  const row = page.getByTestId('task-row')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Write report')
  await expect(row).toContainText('Work')
  await expect(row).toContainText('1h')

  const block = page.getByTestId('block')
  await expect(block).toHaveCount(1)
  await expect(block).toContainText('Write report')
  await expect(block).toContainText('10:00–11:00')
})

test('an undated task lands on today and in the inbox, and can be blocked', async ({ page }) => {
  await capture(page, 'Buy milk')
  await expect(page.getByTestId('task-row')).toContainText('Buy milk')
  await expect(page.getByTestId('inbox-count').first()).toHaveText('1')

  await expect(page.getByTestId('block')).toHaveCount(0)
  // Blocking asks for a time first; nothing is placed until it is saved.
  await page.getByRole('button', { name: 'Block' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Buy milk')
  await expect(page.getByTestId('block')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByTestId('block')).toContainText('Buy milk')
})

test('dragging a block moves it in 15-minute steps', async ({ page }) => {
  await capture(page, 'Deep work at 10:00 1h')
  const block = page.getByTestId('block')
  await expect(block).toContainText('10:00–11:00')
  await block.scrollIntoViewIfNeeded()
  const box = (await block.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + 10)
  await page.mouse.down()
  // One hour is 52px tall.
  await page.mouse.move(box.x + box.width / 2, box.y + 10 + 78, { steps: 6 })
  await page.mouse.up()
  await expect(block).toContainText('11:30–12:30')
})

test('resizing a block changes its duration', async ({ page }) => {
  await capture(page, 'Deep work at 10:00 1h')
  const block = page.getByTestId('block')
  await block.scrollIntoViewIfNeeded()
  const box = (await block.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 3)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 3 + 26, { steps: 4 })
  await page.mouse.up()
  await expect(block).toContainText('10:00–11:30')
})

test('clicking the timeline adds a free-form block', async ({ page }) => {
  const timeline = page.getByTestId('timeline')
  await timeline.locator('[data-hour="13"]').click({ position: { x: 200, y: 5 } })
  await page.getByLabel('Label').fill('Lunch')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByTestId('block')).toContainText('Lunch')
  await expect(page.getByTestId('block')).toContainText('13:00–13:30')
})

test('completing a task moves it to Done, and data survives a reload', async ({ page }) => {
  await capture(page, 'Pay rent')
  await capture(page, 'Call mum')
  await page.getByRole('checkbox', { name: 'Complete Pay rent' }).click()
  await expect(page.getByText('Done · 1')).toBeVisible()
  await expect(page.getByText('Planned · 1')).toBeVisible()

  // Wait out the debounced save before reloading.
  await page.waitForFunction(() => localStorage.getItem('tempo:v1')?.includes('Call mum'))
  await page.reload()
  await expect(page.getByText('Done · 1')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Complete Call mum' })).toBeVisible()
})

test('the area filter hides other areas', async ({ page }) => {
  await capture(page, 'Ship feature #work')
  await capture(page, 'Book flights #personal')
  await page.getByLabel('Area filter').getByRole('button', { name: 'Personal' }).click()
  await expect(page.getByTestId('task-row')).toHaveCount(1)
  await expect(page.getByTestId('task-row')).toContainText('Book flights')
})

test('a task for tomorrow shows in Upcoming, and Plan day pulls in the backlog', async ({ page }) => {
  await capture(page, 'Dentist tomorrow')
  await expect(page.getByTestId('task-row')).toHaveCount(0)
  await page.getByRole('button', { name: 'Upcoming' }).click()
  await expect(page.getByTestId('task-row')).toContainText('Dentist')

  await page.getByRole('button', { name: 'Areas' }).click()
  await page.getByLabel('Add to Work…').fill('Refactor sync')
  await page.getByLabel('Add to Work…').press('Enter')

  await page.getByRole('button', { name: 'Today', exact: true }).click()
  await expect(page.getByTestId('task-row')).toHaveCount(0)
  await page.getByRole('button', { name: 'Plan day' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '+ Today' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Auto-block' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('task-row')).toContainText('Refactor sync')
  await expect(page.getByTestId('block')).toContainText('Refactor sync')
})

test('the editor sets a Jira link and a repeat', async ({ page }) => {
  await capture(page, 'Fix login POD-123')
  await page.getByRole('button', { name: 'Details for Fix login POD-123' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Jira key or link').fill('https://example.atlassian.net/browse/POD-123')
  await dialog.getByLabel('Repeat').selectOption('weekdays')
  await dialog.getByRole('button', { name: 'Done' }).click()
  const row = page.getByTestId('task-row')
  await expect(row.getByRole('link', { name: 'POD-123' })).toHaveAttribute(
    'href',
    'https://example.atlassian.net/browse/POD-123',
  )
  await expect(row).toContainText('weekdays')

  await page.getByRole('checkbox', { name: 'Complete Fix login POD-123' }).click()
  await expect(page.getByText('Done · 1')).toBeVisible()
  await page.getByRole('button', { name: 'Upcoming' }).click()
  await expect(page.getByTestId('task-row')).toContainText('Fix login POD-123')
})

test('planned tasks with a time come first in time order, showing their slot', async ({ page }) => {
  await page.goto('/')
  const input = page.getByLabel('Quick capture')
  for (const t of ['Evening run today at 19:00 30m', 'Loose end today', 'Standup today at 09:30 15m']) {
    await input.fill(t)
    await input.press('Enter')
  }
  const timed = page.getByTestId('planned-timed').getByTestId('task-row')
  await expect(timed).toHaveCount(2)
  await expect(timed.nth(0)).toContainText('Standup')
  await expect(timed.nth(0)).toContainText('09:30–09:45')
  await expect(timed.nth(1)).toContainText('19:00–19:30')
  await expect(page.getByLabel('No time yet').getByTestId('task-row')).toHaveText(/Loose end/)
  await expect(page.getByText('No time yet · 1')).toBeVisible()
  await expect(page.getByText('Planned · 3')).toBeVisible()
})

test('a day planned past its length shows how far over it is', async ({ page }) => {
  await page.goto('/')
  const input = page.getByLabel('Quick capture')
  await input.fill('Big job today 6h')
  await input.press('Enter')
  await expect(page.getByTestId('overload')).toHaveCount(0)
  await input.fill('Another job today 3h')
  await input.press('Enter')
  await expect(page.getByTestId('day-summary')).toContainText('9h left')
  await expect(page.getByTestId('overload')).toHaveText('1h over')

  await page.getByRole('button', { name: 'Settings', exact: true }).first().click()
  await page.getByLabel('Hours of work a day can hold').selectOption('0')
  await page.getByRole('button', { name: 'Today', exact: true }).first().click()
  await expect(page.getByTestId('overload')).toHaveCount(0)
})

test('Upcoming shows what slipped, each day with its load, later weeks and undated tasks, and adds to a day', async ({ page }) => {
  await capture(page, 'Essay tomorrow 2-4pm')
  await capture(page, 'Tax return in 3 weeks')
  await page.getByRole('button', { name: 'Areas' }).click()
  await page.getByLabel('Add to Work…').fill('Someday idea')
  await page.getByLabel('Add to Work…').press('Enter')

  await page.getByRole('button', { name: 'Upcoming' }).click()
  await expect(page.getByTestId('upcoming-summary')).toHaveText('1 task in the next 7 days · 1 with no date')
  const tomorrow = page.getByTestId('upcoming-day').first()
  await expect(tomorrow).toContainText('1 task · 2h')
  await expect(tomorrow.getByTestId('task-row')).toContainText('Essay')
  await expect(tomorrow.getByTestId('task-row')).toContainText('14:00')

  await tomorrow.getByLabel('Add to Tomorrow…').fill('Read notes 30m')
  await tomorrow.getByLabel('Add to Tomorrow…').press('Enter')
  await expect(tomorrow).toContainText('2 tasks · 2h 30m')

  await expect(page.getByTestId('upcoming-later')).toContainText('Tax return')
  await expect(page.getByTestId('undated-row')).toHaveCount(0)
  await page.getByRole('button', { name: /No date · 1/ }).click()
  await expect(page.getByTestId('undated-row')).toContainText('Someday idea')
})
