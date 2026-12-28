import { expect, test, type Page } from '@playwright/test'

const capture = async (page: Page, text: string) => {
  const input = page.getByLabel('Quick capture')
  await input.fill(text)
  await input.press('Enter')
  await expect(input).toHaveValue('')
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 9, 40) })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

test('a task is added with every detail, including its time, from one form', async ({ page }) => {
  await page.getByRole('button', { name: 'Add with details' }).click()
  const dialog = page.getByRole('dialog', { name: 'New task' })
  await expect(dialog.getByLabel('Title')).toBeFocused()
  await expect(dialog.getByRole('button', { name: 'Add task' })).toBeDisabled()

  await dialog.getByLabel('Title').fill('Quarterly review')
  await dialog.getByLabel('Notes').fill('Bring the numbers')
  await dialog.getByRole('button', { name: 'Tomorrow' }).click()
  await dialog.getByLabel('Time', { exact: true }).fill('14:00')
  await dialog.getByLabel('Length').selectOption('90')
  await expect(dialog.getByTestId('task-time')).toHaveText('On the timeline 14:00 to 15:30.')
  await dialog.getByLabel('Area').selectOption({ label: 'Work' })
  await dialog.getByLabel('Priority').selectOption('3')
  await dialog.getByRole('button', { name: 'Add task' }).click()
  await expect(dialog).toHaveCount(0)

  // Nothing lands on today; it is on tomorrow with its block.
  await expect(page.getByTestId('task-row')).toHaveCount(0)
  await page.getByRole('button', { name: 'Next day' }).click()
  const row = page.getByTestId('task-row')
  await expect(row).toContainText('Quarterly review')
  await expect(row).toContainText('!!!')
  await expect(row).toContainText('Work')
  await expect(row).toContainText('14:00')
  await expect(page.getByTestId('block')).toContainText('14:00–15:30')
})

test('cancelling the form adds nothing', async ({ page }) => {
  await page.getByRole('button', { name: 'Add with details' }).click()
  const dialog = page.getByRole('dialog', { name: 'New task' })
  await dialog.getByLabel('Title').fill('Never mind')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByTestId('task-row')).toHaveCount(0)
})

test('the form opens filled in from what was typed in the capture box', async ({ page }) => {
  await page.getByLabel('Quick capture').fill('Call plumber tomorrow at 3pm 30m #personal p1')
  await page.getByLabel('Quick capture').press('Shift+Enter')
  const dialog = page.getByRole('dialog', { name: 'New task' })
  await expect(dialog.getByLabel('Title')).toHaveValue('Call plumber')
  await expect(dialog.getByLabel('Do on')).toHaveValue('2026-12-29')
  await expect(dialog.getByLabel('Time', { exact: true })).toHaveValue('15:00')
  await expect(dialog.getByLabel('Length')).toHaveValue('30')
  await expect(dialog.getByLabel('Priority')).toHaveValue('3')
  await expect(page.getByLabel('Quick capture')).toHaveValue('')
})

test('an existing task gets, changes and loses its time in the editor', async ({ page }) => {
  await capture(page, 'Write proposal')
  await page.getByRole('button', { name: 'Details for Write proposal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Task' })
  await expect(dialog.getByTestId('task-time')).toContainText('No set time')
  await dialog.getByLabel('Time', { exact: true }).fill('11:00')
  await expect(page.getByTestId('block')).toContainText('11:00–11:30')
  await dialog.getByLabel('Length').selectOption('60')
  await expect(page.getByTestId('block')).toContainText('11:00–12:00')

  // Moving it to tomorrow takes the block along.
  await dialog.getByRole('button', { name: 'Tomorrow' }).click()
  await expect(page.getByTestId('block')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Next day' }).click()
  await expect(page.getByTestId('block')).toContainText('11:00–12:00')

  await page.getByRole('button', { name: 'Details for Write proposal' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear time' }).click()
  await expect(page.getByTestId('block')).toHaveCount(0)
})
