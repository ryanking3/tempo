import { expect, test, type Page } from '@playwright/test'

const capture = async (page: Page, text: string) => {
  const input = page.getByLabel('Quick capture')
  await input.fill(text)
  await input.press('Enter')
  await expect(input).toHaveValue('')
}

const nav = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first().click()

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 9, 40) })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

async function seed(page: Page) {
  await capture(page, 'Write design doc at 10:00 1h #work')
  await capture(page, 'Dentist wed at 14:00')
  await nav(page, 'Areas')
  for (const title of ['Refactor sync', 'Sort the garage', 'Learn piano', 'Read sync paper', 'Plan holiday']) {
    await page.getByLabel('Add to Work…').fill(title)
    await page.getByLabel('Add to Work…').press('Enter')
  }
  await nav(page, 'Notes')
  await page.getByRole('button', { name: 'New note' }).click()
  await page.getByLabel('Note', { exact: true }).fill('Sync design\nlast write wins')
  await nav(page, 'Today')
}

test('search finds tasks, calendar blocks and notes, and opens what is picked', async ({ page }) => {
  await seed(page)
  await page.keyboard.press('ControlOrMeta+k')
  const dialog = page.getByRole('dialog', { name: 'Search' })
  const input = dialog.getByRole('textbox', { name: 'Search' })
  await expect(input).toBeFocused()
  const results = dialog.getByTestId('search-result')
  await expect(results).toHaveCount(0)

  await input.fill('sync')
  // Tasks before notes; the two tasks in either order.
  await expect(results).toHaveCount(3)
  await expect(results.nth(2)).toContainText('Sync design')
  await expect(dialog.getByRole('listbox')).toContainText('Refactor sync')
  await expect(dialog.getByRole('listbox')).toContainText('Read sync paper')
  await input.fill('design')
  await expect(results).toHaveText([/Write design doc/, /Sync design/])

  // Scopes narrow it.
  await dialog.getByRole('button', { name: 'Notes', exact: true }).click()
  await expect(results).toHaveText([/Sync design/])
  await dialog.getByRole('button', { name: 'Calendar' }).click()
  await expect(results).toHaveText([/Write design doc.*10:00–11:00/])

  // Enter opens the selected result: the day the block is on.
  await input.fill('dentist')
  await expect(results).toHaveText([/Dentist.*14:00–14:30/])
  await input.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Wed, Dec 30' })).toBeVisible()
  await expect(page.getByTestId('block')).toContainText('Dentist')

  // A note opens in Notes; a task opens its details.
  await page.getByRole('button', { name: 'Search' }).click()
  await page.getByRole('dialog', { name: 'Search' }).getByRole('textbox').fill('last write')
  await page.getByTestId('search-result').click()
  await expect(page.getByLabel('Note', { exact: true })).toHaveValue('Sync design\nlast write wins')

  await page.keyboard.press('ControlOrMeta+k')
  await page.getByRole('dialog', { name: 'Search' }).getByRole('textbox').fill('garage')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Task' }).getByLabel('Title')).toHaveValue('Sort the garage')
})

test('the Backlog scope lists every undated task without typing', async ({ page }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Search' }).click()
  const dialog = page.getByRole('dialog', { name: 'Search' })
  await dialog.getByRole('button', { name: 'Backlog' }).click()
  await expect(dialog.getByTestId('search-result')).toHaveCount(5)
  await dialog.getByRole('textbox').fill('piano')
  await expect(dialog.getByTestId('search-result')).toHaveText([/Learn piano/])
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('the backlog shows on the day and a task is planned from it in one click', async ({ page }) => {
  await seed(page)
  const backlog = page.getByRole('region', { name: 'Backlog' })
  await expect(backlog).toContainText('Backlog · 5')
  await expect(backlog.getByTestId('backlog-row')).toHaveCount(4)
  await backlog.getByRole('button', { name: 'Show all 5' }).click()
  await expect(backlog.getByTestId('backlog-row')).toHaveCount(5)

  const row = backlog.getByTestId('backlog-row').filter({ hasText: 'Learn piano' })
  await row.getByRole('button', { name: '→ Today' }).click()
  await expect(backlog).toContainText('Backlog · 4')
  await expect(page.getByTestId('task-row').filter({ hasText: 'Learn piano' })).toHaveCount(1)
})
