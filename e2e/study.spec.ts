import { expect, test, type Page } from '@playwright/test'

const nav = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first()

test.beforeEach(async ({ page }) => {
  // A Monday, so the plan and the review dates are known.
  await page.clock.setFixedTime(new Date(2026, 11, 28, 10, 0))
  await page.goto('/')
})

async function turnOn(page: Page) {
  await nav(page, 'Settings').click()
  await page.getByRole('button', { name: 'Turn on study mode' }).click()
}

test('study mode is off until turned on, and turning it off hides it without losing anything', async ({ page }) => {
  await expect(nav(page, 'Exams')).toHaveCount(0)
  await turnOn(page)
  await nav(page, 'Exams').click()
  await expect(page.getByText('No exams yet.')).toBeVisible()

  await page.getByLabel('New exam').fill('Cardiology')
  await page.getByLabel('Exam date').fill('2027-01-07')
  await page.getByRole('button', { name: 'Add exam' }).click()
  await expect(page.getByTestId('exam-when')).toHaveText('in 10 days')

  await nav(page, 'Today').click()
  await expect(page.getByTestId('exam-countdown')).toHaveText('Cardiologyin 10 days')

  await nav(page, 'Settings').click()
  await page.getByRole('button', { name: 'Turn off study mode' }).click()
  await expect(nav(page, 'Exams')).toHaveCount(0)
  await nav(page, 'Today').click()
  await expect(page.getByTestId('exam-countdown')).toHaveCount(0)

  // Back on: the exam is still there.
  await turnOn(page)
  await nav(page, 'Exams').click()
  await expect(page.getByLabel('Exam name')).toHaveValue('Cardiology')
})

test('an exam is planned into study tasks, and finishing one offers spaced reviews', async ({ page }) => {
  await turnOn(page)
  await nav(page, 'Exams').click()
  await page.getByLabel('New exam').fill('Cardiology')
  await page.getByLabel('Exam date').fill('2027-01-07')
  await page.getByRole('button', { name: 'Add exam' }).click()

  const plan = page.getByRole('button', { name: 'Plan study sessions' })
  await expect(plan).toBeDisabled()
  const add = page.getByLabel('Add topic to Cardiology')
  await add.fill('Arrhythmias')
  await add.press('Enter')
  await add.fill('Heart failure')
  await add.press('Enter')
  await expect(page.getByTestId('topic-row')).toHaveCount(2)
  await page.getByLabel('Confidence in Arrhythmias').selectOption('1')

  // One hour on Mondays only: two Mondays before the exam.
  for (const day of ['Tue', 'Wed', 'Thu', 'Fri', 'Sat']) await page.getByLabel(`Study hours on ${day}`).fill('0')
  await page.getByLabel('Study hours on Mon').fill('1')
  await plan.click()
  await expect(page.getByTestId('toast')).toContainText('Planned 2 study sessions')
  await expect(page.getByTestId('exam-summary')).toContainText('0 of 2 sessions done · 2h left')
  await expect(page.getByRole('button', { name: 'Update plan' })).toBeVisible()

  await nav(page, 'Today').click()
  const row = page.getByTestId('task-row').filter({ hasText: 'Study: Arrhythmias' })
  await expect(row).toHaveCount(1)
  await row.getByRole('checkbox').click()
  const toast = page.getByTestId('toast')
  await toast.getByRole('button', { name: 'Add reviews' }).click()
  // 1, 3 and 7 days on; 14 would be after the exam.
  await expect(toast).toContainText('Added 3 reviews')

  await nav(page, 'Upcoming').click()
  await expect(page.getByTestId('task-row').filter({ hasText: 'Review: Arrhythmias' })).toHaveCount(3)

  await nav(page, 'Exams').click()
  await expect(page.getByTestId('exam-summary')).toContainText('1 of 5 sessions done')

  // The week review adds the study time up for each exam.
  await nav(page, 'Today').click()
  await page.getByRole('tab', { name: 'Week' }).click()
  await page.getByRole('button', { name: 'Review week' }).click()
  const review = page.getByRole('dialog')
  await expect(review.getByLabel('Study by subject')).toContainText('Study · 1h')
  await expect(review.getByTestId('study-subject')).toHaveText(/Cardiology.*1 session · 1h/)
  await expect(review.getByLabel('Study by topic')).toContainText('Arrhythmias')
  await review.getByRole('button', { name: 'Done', exact: true }).click()
  await page.getByRole('tab', { name: 'Day' }).click()
  await nav(page, 'Exams').click()

  // Deleting the exam removes what is still open, and can be undone.
  await page.getByRole('button', { name: 'Delete Cardiology' }).click()
  await expect(page.getByTestId('exam-card')).toHaveCount(0)
  await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('exam-summary')).toContainText('1 of 5 sessions done')
})

test('the day review saves what was learned to a Learning log note', async ({ page }) => {
  await nav(page, 'Today').click()
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  await expect(page.getByLabel('Learning log entry')).toHaveCount(0)
  await page.getByRole('button', { name: 'Done', exact: true }).click()

  await turnOn(page)
  await nav(page, 'Today').click()
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  const entry = page.getByLabel('Learning log entry')
  await entry.fill('Check potassium before digoxin')
  await entry.press('Enter')
  await entry.fill('Murmurs: timing first')
  await entry.press('Enter')
  await expect(page.getByTestId('log-entries').getByRole('listitem')).toHaveCount(2)

  await page.getByRole('button', { name: 'Open note' }).click()
  await expect(page.getByLabel('Note', { exact: true })).toHaveValue(
    'Learning log\n\n2026-12-28\n- Check potassium before digoxin\n- Murmurs: timing first',
  )
  await expect(page.getByTestId('note-item')).toHaveCount(1)
})

test('the timer for a planned study session starts at the session’s own length', async ({ page }) => {
  await turnOn(page)
  await nav(page, 'Exams').click()
  await page.getByLabel('New exam').fill('Cardiology')
  await page.getByLabel('Exam date').fill('2027-01-07')
  await page.getByRole('button', { name: 'Add exam' }).click()
  const add = page.getByLabel('Add topic to Cardiology')
  await add.fill('Arrhythmias')
  await add.press('Enter')
  for (const day of ['Tue', 'Wed', 'Thu', 'Fri', 'Sat']) await page.getByLabel(`Study hours on ${day}`).fill('0')
  await page.getByLabel('Study hours on Mon').fill('1')
  await page.getByRole('button', { name: 'Plan study sessions' }).click()

  await nav(page, 'Today').click()
  await page.getByRole('button', { name: 'Details for Study: Arrhythmias' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Focus' }).click()
  const timer = page.getByRole('dialog', { name: 'Timer' })
  await expect(timer.getByLabel('Minutes')).toHaveValue('60')
  await expect(timer).toContainText('Study: Arrhythmias')

  // The usual length for other timers is left as it was.
  await timer.getByRole('button', { name: /^Start/ }).click()
  await timer.getByRole('button', { name: 'Stop' }).click()
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Timer' }).getByLabel('Minutes')).toHaveValue('25')
})
