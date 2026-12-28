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

test('the week view shows seven days with each day\'s tasks', async ({ page }) => {
  await capture(page, 'Standup at 10:00 15m')
  await capture(page, 'Buy milk')
  await capture(page, 'Dentist wed at 14:00')
  await page.getByRole('tab', { name: 'Week' }).click()

  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible()
  await expect(page.getByTestId('week-day')).toHaveCount(7)
  // Timed tasks first.
  await expect(day(page, 0).getByTestId('week-task')).toHaveText([/Standup\s*10:00/, 'Buy milk'])
  await expect(day(page, 2).getByTestId('week-task')).toHaveText([/Dentist\s*14:00/])
  await expect(page.getByTestId('day-summary')).toHaveText('0 of 3 done')

  await day(page, 0).getByRole('checkbox', { name: 'Complete Buy milk' }).click()
  await expect(page.getByTestId('day-summary')).toHaveText('1 of 3 done')
})

test('dragging a task to another day moves it and its time block', async ({ page }) => {
  await capture(page, 'Standup at 10:00 15m')
  await page.getByRole('tab', { name: 'Week' }).click()
  await day(page, 0).getByTestId('week-task').dragTo(day(page, 3))
  await expect(day(page, 0).getByTestId('week-task')).toHaveCount(0)
  await expect(day(page, 3).getByTestId('week-task')).toHaveText([/Standup\s*10:00/])

  // Opening that day shows the task and its block.
  await day(page, 3).getByRole('button', { name: /Thu/ }).click()
  await expect(page.getByTestId('task-row')).toContainText('Standup')
  await expect(page.getByTestId('block')).toContainText('10:00–10:15')
})

test('a task can be added straight onto a day, and the arrows move by a week', async ({ page }) => {
  await page.getByRole('tab', { name: 'Week' }).click()
  const add = day(page, 4).getByRole('textbox')
  await add.fill('Pay rent')
  await add.press('Enter')
  await expect(day(page, 4).getByTestId('week-task')).toHaveText(['Pay rent'])

  await page.getByRole('button', { name: 'Next week' }).click()
  await expect(page.getByRole('heading', { name: 'Next week' })).toBeVisible()
  await expect(page.getByTestId('week-task')).toHaveCount(0)
  await page.getByRole('button', { name: 'Today', exact: true }).last().click()
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible()

  await page.getByRole('tab', { name: 'Day' }).click()
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})
