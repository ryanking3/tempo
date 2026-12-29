import { expect, test, type Page } from '@playwright/test'

const capture = async (page: Page, text: string) => {
  const input = page.getByLabel('Quick capture')
  await input.fill(text)
  await input.press('Enter')
  await expect(input).toHaveValue('')
}

// Monday 28 December 2026, so the week runs 28 Dec to 3 Jan.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 9, 40) })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

const day = (page: Page, n: number) => page.getByTestId('week-day').nth(n)

/** Which day column (0 = Monday) a block sits in, from its position. */
const columnOf = async (page: Page, text: string) => {
  const block = (await page.getByTestId('block').filter({ hasText: text }).boundingBox())!
  const first = (await day(page, 0).boundingBox())!
  return Math.floor((block.x + block.width / 2 - first.x) / first.width)
}

test('the week is a calendar: timed tasks on the grid, untimed ones above their day', async ({ page }) => {
  await capture(page, 'Standup at 10:00 1h')
  await capture(page, 'Buy milk')
  await capture(page, 'Dentist wed at 14:00 1h')
  await page.getByRole('tab', { name: 'Week' }).click()

  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible()
  await expect(page.getByTestId('week-day')).toHaveCount(7)
  await expect(day(page, 0).getByTestId('untimed-task')).toHaveText(['Buy milk'])
  await expect(page.getByTestId('block')).toHaveCount(2)
  expect(await columnOf(page, 'Standup')).toBe(0)
  expect(await columnOf(page, 'Dentist')).toBe(2)
  await expect(page.getByTestId('day-summary')).toHaveText('0 of 3 done')

  await day(page, 0).getByRole('checkbox', { name: 'Complete Buy milk' }).click()
  await expect(page.getByTestId('day-summary')).toHaveText('1 of 3 done')
})

test('dragging a block to another day and time moves it and its task', async ({ page }) => {
  await capture(page, 'Standup at 10:00 1h')
  await page.getByRole('tab', { name: 'Week' }).click()
  const block = page.getByTestId('block')
  await block.scrollIntoViewIfNeeded()
  const box = (await block.boundingBox())!
  const col = (await day(page, 0).boundingBox())!.width
  await page.mouse.move(box.x + box.width / 2, box.y + 20)
  await page.mouse.down()
  // Three days right, and an hour and a half later (52px an hour).
  await page.mouse.move(box.x + box.width / 2 + col * 3, box.y + 20 + 78, { steps: 8 })
  await page.mouse.up()
  expect(await columnOf(page, 'Standup')).toBe(3)
  await expect(block).toContainText('11:30–12:30')

  // Opening Thursday shows the task there with its new time.
  await day(page, 3).getByRole('button', { name: /Thu/ }).click()
  await expect(page.getByTestId('task-row')).toContainText('Standup')
  await expect(page.getByTestId('task-row')).toContainText('11:30')
})

test('an untimed task is given a time by dropping it on the grid, on any day', async ({ page }) => {
  await capture(page, 'Write proposal')
  await page.getByRole('tab', { name: 'Week' }).click()
  const hour = page.getByTestId('timeline').locator('[data-hour="15"]')
  await hour.scrollIntoViewIfNeeded()
  const first = (await day(page, 0).boundingBox())!
  const row = (await hour.boundingBox())!
  // Drop on Wednesday (the third column) at 15:00.
  await day(page, 0).getByTestId('untimed-task').dragTo(hour, {
    targetPosition: { x: first.x - row.x + first.width * 2.5, y: 2 },
  })
  await expect(page.getByTestId('untimed-task')).toHaveCount(0)
  await expect(page.getByTestId('block')).toContainText('Write proposal')
  expect(await columnOf(page, 'Write proposal')).toBe(2)
})

test('a task can be added onto a day and moved by dropping it on another day', async ({ page }) => {
  await page.getByRole('tab', { name: 'Week' }).click()
  const add = day(page, 4).getByRole('textbox')
  await add.fill('Pay rent')
  await add.press('Enter')
  await expect(day(page, 4).getByTestId('untimed-task')).toHaveText(['Pay rent'])
  await day(page, 4).getByTestId('untimed-task').dragTo(day(page, 1))
  await expect(day(page, 1).getByTestId('untimed-task')).toHaveText(['Pay rent'])
  await expect(day(page, 4).getByTestId('untimed-task')).toHaveCount(0)
})

test('drawing on the week grid makes a block on that day, and the arrows move by a week', async ({ page }) => {
  await page.getByRole('tab', { name: 'Week' }).click()
  const hour = page.getByTestId('timeline').locator('[data-hour="13"]')
  await hour.scrollIntoViewIfNeeded()
  const first = (await day(page, 0).boundingBox())!
  const row = (await hour.boundingBox())!
  const x = first.x + first.width * 5.5
  await page.mouse.move(x, row.y + 1)
  await page.mouse.down()
  await page.mouse.move(x, row.y + 53, { steps: 5 })
  await page.mouse.up()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByTestId('block-range')).toHaveText('13:00 to 14:00')
  await dialog.getByLabel('Label').fill('Football')
  await dialog.getByRole('button', { name: 'Save' }).click()
  expect(await columnOf(page, 'Football')).toBe(5)

  await page.getByRole('button', { name: 'Next week' }).click()
  await expect(page.getByRole('heading', { name: 'Next week' })).toBeVisible()
  await expect(page.getByTestId('block')).toHaveCount(0)
  await page.getByRole('button', { name: 'Today', exact: true }).last().click()
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible()
  await page.getByRole('tab', { name: 'Day' }).click()
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

test('the week review sums up the week and moves what is left to next Monday', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 30, 10, 0))
  await page.goto('/')
  const input = page.getByLabel('Quick capture')
  for (const t of ['Ship report today #work', 'Call bank today #personal', 'Tidy desk tomorrow #personal']) {
    await input.fill(t)
    await input.press('Enter')
  }
  await page.getByTestId('task-row').filter({ hasText: 'Ship report' }).getByRole('checkbox').click()

  await page.getByRole('tab', { name: 'Week' }).click()
  await page.getByRole('button', { name: 'Review week' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByTestId('week-summary')).toContainText('1done')
  await expect(dialog.getByTestId('week-summary')).toContainText('2left')
  await expect(dialog.getByLabel('Done by area')).toContainText('Work')
  await expect(dialog.getByText('Unfinished · 2')).toBeVisible()

  await dialog.getByRole('button', { name: 'Move all to next Monday' }).click()
  await expect(dialog.getByText('Nothing left over from this week.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Done', exact: true }).click()
  await page.getByRole('button', { name: 'Next week' }).click()
  await expect(page.getByTestId('untimed-task')).toHaveCount(2)
})
