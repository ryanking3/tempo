import { expect, test } from '@playwright/test'

test('on a phone the Exams screen fits the width with every tab in reach', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Turn on study mode' }).click()
  await page.getByRole('button', { name: 'Exams', exact: true }).click()
  await page.getByLabel('New exam').fill('Pharmacology and therapeutics finals')
  await page.getByRole('button', { name: 'Add exam' }).click()
  const add = page.getByLabel('Add topic to Pharmacology and therapeutics finals')
  await add.fill('Antiarrhythmic drugs and their mechanisms')
  await add.press('Enter')
  await expect(page.getByTestId('topic-row')).toHaveCount(1)
  await page.getByRole('button', { name: 'Plan study sessions' }).click()
  await expect(page.getByTestId('toast')).toContainText('Planned')

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  // Sessions go to the Study area, so the Inbox tab has no count.
  await expect(page.getByTestId('inbox-count')).toHaveCount(0)
  for (const name of ['Today', 'Inbox', 'Upcoming', 'Exams', 'Notes', 'Habits', 'Areas']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeInViewport()
  }
})
