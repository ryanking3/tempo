import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Notes', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible()
})

test('notes are written, listed by their first line, searched and kept after a reload', async ({ page }) => {
  await expect(page.getByText('No notes yet')).toBeVisible()
  await page.getByRole('button', { name: 'New note' }).click()
  const editor = page.getByLabel('Note', { exact: true })
  await expect(editor).toBeFocused()
  await editor.fill('Trip ideas\nLisbon in May\nBook flights')

  await page.getByRole('button', { name: 'New note' }).click()
  await page.getByLabel('Note', { exact: true }).fill('Groceries\nmilk, eggs')

  // Most recently edited first; the first line is the title.
  const items = page.getByTestId('note-item')
  await expect(items).toHaveCount(2)
  await expect(items.nth(0)).toContainText('Groceries')
  await expect(items.nth(0)).toContainText('milk, eggs')
  await expect(items.nth(1)).toContainText('Trip ideas')

  await page.getByLabel('Search notes').fill('lisbon')
  await expect(items).toHaveCount(1)
  await expect(items).toContainText('Trip ideas')
  await page.getByLabel('Search notes').fill('zzz')
  await expect(page.getByText('No notes match that search.')).toBeVisible()
  await page.getByLabel('Search notes').fill('')

  await items.nth(1).click()
  await expect(page.getByLabel('Note', { exact: true })).toHaveValue('Trip ideas\nLisbon in May\nBook flights')

  await page.waitForFunction(() => localStorage.getItem('tempo:v1')?.includes('Lisbon in May'))
  await page.reload()
  await page.getByRole('button', { name: 'Notes', exact: true }).first().click()
  await expect(page.getByTestId('note-item')).toHaveCount(2)
})

test('deleting a note can be undone', async ({ page }) => {
  await page.getByRole('button', { name: 'New note' }).click()
  await page.getByLabel('Note', { exact: true }).fill('Keep me')
  await page.getByRole('button', { name: 'Delete note' }).click()
  await expect(page.getByTestId('note-item')).toHaveCount(0)
  await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('note-item')).toContainText('Keep me')
})
