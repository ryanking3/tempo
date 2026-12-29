import { expect, test, type Page } from '@playwright/test'

const capture = async (page: Page, text: string) => {
  const input = page.getByLabel('Quick capture')
  await input.fill(text)
  await input.press('Enter')
  await expect(input).toHaveValue('')
}

const nav = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first().click()

const titles = (page: Page) => page.getByTestId('task-row').locator('button.text-left > div:first-child')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

test('a habit is ticked on Today and builds a streak', async ({ page }) => {
  await expect(page.getByTestId('day-habits')).toHaveCount(0)
  await nav(page, 'Habits')
  await page.getByLabel('New habit…').fill('Read 20 pages')
  await page.getByLabel('New habit…').press('Enter')
  await expect(page.getByTestId('habit-card').getByTestId('streak')).toContainText('0d')

  await nav(page, 'Today')
  await expect(page.getByText('Habits · 0/1')).toBeVisible()
  await page.getByRole('checkbox', { name: 'Read 20 pages' }).click()
  await expect(page.getByText('Habits · 1/1')).toBeVisible()
  await expect(page.getByTestId('habit-row')).toContainText('1d')

  // Yesterday has its own state.
  await page.getByRole('button', { name: 'Previous day' }).click()
  await expect(page.getByRole('checkbox', { name: 'Read 20 pages' })).toHaveAttribute('aria-checked', 'false')
  await page.getByRole('checkbox', { name: 'Read 20 pages' }).click()
  await nav(page, 'Habits')
  await expect(page.getByTestId('habit-card').getByTestId('streak')).toContainText('2d')
})

test('a routine shows its steps each day with progress', async ({ page }) => {
  await nav(page, 'Habits')
  await page.getByLabel('New routine…').fill('Morning')
  await page.getByLabel('New routine…').press('Enter')
  const add = page.getByLabel('Add step to Morning…')
  for (const step of ['Make bed', 'Stretch']) {
    await add.fill(step)
    await add.press('Enter')
  }

  await nav(page, 'Today')
  await expect(page.getByText('Morning · 0/2')).toBeVisible()
  await page.getByRole('checkbox', { name: 'Stretch' }).click()
  await expect(page.getByText('Morning · 1/2')).toBeVisible()

  await page.getByRole('button', { name: 'Next day' }).click()
  await expect(page.getByText('Morning · 0/2')).toBeVisible()
})

test('dragging a task reorders the day', async ({ page }) => {
  for (const t of ['First', 'Second', 'Third']) await capture(page, t)
  await expect(titles(page)).toHaveText(['First', 'Second', 'Third'])

  const rows = page.getByTestId('task-row')
  const target = (await rows.nth(0).boundingBox())!
  await rows.nth(2).dragTo(rows.nth(0), { targetPosition: { x: target.width / 2, y: 4 } })
  await expect(titles(page)).toHaveText(['Third', 'First', 'Second'])

  await page.waitForFunction(() => localStorage.getItem('tempo:v1')?.includes('Third'))
  await page.reload()
  await expect(titles(page)).toHaveText(['Third', 'First', 'Second'])
})

test('the day review rolls unfinished tasks over', async ({ page }) => {
  await capture(page, 'Finish slides')
  await capture(page, 'Email landlord')
  await capture(page, 'Water plants')
  await page.getByRole('checkbox', { name: 'Complete Water plants' }).click()

  await page.getByRole('button', { name: 'Review', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByTestId('review-summary')).toHaveText(/1done2left/)
  await dialog.getByRole('button', { name: 'Backlog' }).first().click()
  await expect(dialog.getByText('Unfinished · 1')).toBeVisible()
  await dialog.getByRole('button', { name: 'Move all to tomorrow' }).click()
  await expect(dialog.getByText('Everything planned is done.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Done', exact: true }).click()

  await expect(page.getByText('Planned · 0')).toBeVisible()
  await page.getByRole('button', { name: 'Next day' }).click()
  await expect(titles(page)).toHaveText(['Email landlord'])
})

test('a focus session counts down and logs its time on the task', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 10, 0) })
  await page.reload()
  await capture(page, 'Deep work')
  await page.getByRole('button', { name: 'Details for Deep work' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Focus' }).click()

  const bar = page.getByTestId('focus-bar')
  await expect(bar).toContainText('Deep work')
  await expect(bar.getByRole('timer')).toHaveText('25:00')
  await page.clock.runFor('10:00')
  await expect(bar.getByRole('timer')).toHaveText('15:00')

  // The session survives a reload.
  await page.reload()
  await expect(page.getByTestId('focus-bar').getByRole('timer')).toHaveText('15:00')

  await page.clock.runFor('15:01')
  await expect(page.getByTestId('focus-bar')).toHaveCount(0)
  await expect(page.getByTestId('task-row')).toContainText('⏱ 25m')
})

test('stopping a focus session early logs the minutes worked', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 10, 0) })
  await page.reload()
  await capture(page, 'Deep work')
  await page.getByRole('button', { name: 'Details for Deep work' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Focus' }).click()
  await page.clock.runFor('07:30')
  await page.getByTestId('focus-bar').getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByTestId('focus-bar')).toHaveCount(0)
  await expect(page.getByTestId('task-row')).toContainText('⏱ 7m')
})

test('reminders notify before a block starts, once', async ({ page }) => {
  // Stand-in for the browser's notification API, recording what is shown.
  await page.addInitScript(() => {
    const shown: string[] = []
    class FakeNotification {
      static permission = 'granted'
      static requestPermission = async () => 'granted'
      constructor(title: string, options?: { body?: string }) {
        shown.push(`${title} | ${options?.body ?? ''}`)
      }
    }
    Object.assign(window, { Notification: FakeNotification, __shown: shown })
  })
  await page.clock.install({ time: new Date(2026, 11, 28, 9, 57) })
  await page.reload()
  const shown = () => page.evaluate(() => (window as unknown as { __shown: string[] }).__shown)

  await capture(page, 'Standup at 10:00 15m')
  await capture(page, 'Lunch at 13:00')
  expect(await shown()).toEqual([])

  await nav(page, 'Settings')
  await expect(page.getByTestId('reminder-mode')).toContainText('Off')
  await page.getByRole('button', { name: 'Turn on', exact: true }).click()
  await expect(page.getByTestId('reminder-mode')).toContainText('On, while Tempo is open')
  await expect.poll(shown).toEqual(['Standup | Starts at 10:00 (in 3 min)'])

  // Later checks do not repeat it.
  await page.clock.runFor('01:00')
  expect(await shown()).toHaveLength(1)
})

test('voice input fills the capture box for review before saving', async ({ page }) => {
  // Stand-in for the browser's speech recognition: "hears" one phrase.
  await page.addInitScript(() => {
    class FakeRecognition {
      onresult: ((e: unknown) => void) | null = null
      onend: (() => void) | null = null
      start() {
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: 'Call dentist tomorrow at 3 PM for 30 minutes.' }]] })
          this.onend?.()
        }, 50)
      }
      stop() {}
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: FakeRecognition })
  })
  await page.reload()

  await page.getByRole('button', { name: 'Voice input' }).click()
  const input = page.getByLabel('Quick capture')
  await expect(input).toHaveValue('Call dentist tomorrow at 3pm for 30 minutes')
  const preview = page.getByTestId('capture-preview')
  await expect(preview).toContainText('Tomorrow')
  await expect(preview).toContainText('at 15:00')
  await expect(preview).toContainText('30m')

  await input.press('Enter')
  await page.getByRole('button', { name: 'Next day' }).click()
  await expect(page.getByTestId('task-row')).toContainText('Call dentist')
  await expect(page.getByTestId('block')).toContainText('15:00–15:30')
})

test('the voice button is hidden when the browser has no speech recognition', async ({ page }) => {
  await page.addInitScript(() => {
    for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) delete (window as unknown as Record<string, unknown>)[k]
  })
  await page.reload()
  await expect(page.getByLabel('Quick capture')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Voice input' })).toHaveCount(0)
})

test('completing a task can be undone from the toast', async ({ page }) => {
  await capture(page, 'Pay rent')
  await page.getByRole('checkbox', { name: 'Complete Pay rent' }).click()
  await expect(page.getByText('Done · 1')).toBeVisible()
  const toast = page.getByTestId('toast')
  await expect(toast).toContainText('Completed “Pay rent”')
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(toast).toHaveCount(0)
  await expect(page.getByText('Planned · 1')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Complete Pay rent' })).toBeVisible()
})

test('deleting a task can be undone', async ({ page }) => {
  await capture(page, 'Draft report at 11:00 1h')
  await page.getByRole('button', { name: 'Details for Draft report' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByTestId('task-row')).toHaveCount(0)
  await expect(page.getByTestId('block')).toHaveCount(0)
  await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('task-row')).toContainText('Draft report')
  await expect(page.getByTestId('block')).toContainText('11:00–12:00')
})

test('a first-run example fills the capture box, and hints add tokens', async ({ page }) => {
  await page.getByTestId('empty-day').getByRole('button', { name: 'Gym at 18:00 1h #personal' }).click()
  const input = page.getByLabel('Quick capture')
  await expect(input).toHaveValue('Gym at 18:00 1h #personal')
  await expect(input).toBeFocused()

  // While typing, hints take the place of the area filter.
  await expect(page.getByLabel('Area filter')).toHaveCount(0)
  await page.getByTestId('capture-hints').getByRole('button', { name: 'p1' }).click()
  await expect(input).toHaveValue('Gym at 18:00 1h #personal p1 ')
  await expect(input).toBeFocused()
  await input.press('Enter')

  await expect(page.getByLabel('Area filter')).toBeVisible()
  const row = page.getByTestId('task-row')
  await expect(row).toContainText('!!!')
  await expect(row).toContainText('18:00')
  await expect(page.getByTestId('day-summary')).toHaveText('0 of 1 done · 1h left')
})

test('a task can be completed from its block on the timeline', async ({ page }) => {
  await capture(page, 'Deep work at 10:00 1h')
  await page.getByTestId('block').getByRole('checkbox', { name: 'Complete Deep work' }).click()
  await expect(page.getByText('Done · 1')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('arrow keys move between days and T returns to today', async ({ page }) => {
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('heading', { name: 'Tomorrow' })).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('heading', { name: 'Yesterday' })).toBeVisible()
  await page.keyboard.press('t')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

test('blocking a task asks for its start and length', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 9, 40) })
  await page.reload()
  await capture(page, 'Write proposal')
  await page.getByRole('button', { name: 'Block' }).click()

  const dialog = page.getByRole('dialog')
  // The next free slot is only the suggestion.
  await expect(dialog.getByLabel('Start')).toHaveValue('09:45')
  await expect(dialog.getByLabel('Length')).toHaveValue('30')
  await dialog.getByLabel('Start').fill('14:00')
  await dialog.getByLabel('Length').selectOption('90')
  await expect(dialog.getByTestId('block-range')).toHaveText('14:00 to 15:30')
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(page.getByTestId('block')).toContainText('14:00–15:30')
  const row = page.getByTestId('task-row')
  await expect(row).toContainText('14:00')
  // A task with no estimate takes the block's length.
  await expect(row).toContainText('1h 30m')
})

test('cancelling the time picker places nothing', async ({ page }) => {
  await capture(page, 'Write proposal')
  await page.getByRole('button', { name: 'Block' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByTestId('block')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Block' })).toBeVisible()
})

test('Set time in Plan day opens the picker above it, and Escape closes one dialog at a time', async ({ page }) => {
  await capture(page, 'Write proposal')
  await page.getByRole('button', { name: 'Plan day' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Set time' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(page.getByRole('dialog')).toContainText('Plan today')

  await page.getByRole('dialog').getByRole('button', { name: 'Set time' }).click()
  await page.getByRole('dialog').last().getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Set time' })).toHaveCount(0)
})

test('dragging across the timeline draws a block, which can be given to a task', async ({ page }) => {
  await capture(page, 'Write proposal')
  const hour = page.getByTestId('timeline').locator('[data-hour="14"]')
  await hour.scrollIntoViewIfNeeded()
  const box = (await hour.boundingBox())!
  // One hour is 52px tall: drag from 14:00 down an hour and a half.
  await page.mouse.move(box.x + 200, box.y + 1)
  await page.mouse.down()
  await page.mouse.move(box.x + 200, box.y + 40, { steps: 4 })
  await expect(page.getByTestId('draw-ghost')).toBeVisible()
  await page.mouse.move(box.x + 200, box.y + 79, { steps: 4 })
  await page.mouse.up()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveCount(1)
  await expect(dialog.getByTestId('block-range')).toHaveText('14:00 to 15:30')
  await dialog.getByLabel('Task').selectOption({ label: 'Write proposal' })
  await expect(dialog.getByLabel('Label')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(page.getByTestId('block')).toContainText('Write proposal')
  await expect(page.getByTestId('block')).toContainText('14:00–15:30')
  await expect(page.getByTestId('task-row')).toContainText('14:00')
})

test('a task is renamed in place by clicking its title', async ({ page }) => {
  await capture(page, 'Buy mlk at 10:00')
  await page.getByTestId('task-row').getByText('Buy mlk').click()
  const input = page.getByLabel('Task title')
  await expect(input).toBeFocused()
  await input.fill('Buy milk')
  await input.press('Enter')
  await expect(titles(page)).toHaveText(['Buy milk'])
  await expect(page.getByTestId('block')).toContainText('Buy milk')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Escape cancels, and an empty title keeps the old one.
  await page.getByTestId('task-row').getByText('Buy milk').click()
  await page.getByLabel('Task title').fill('Something else')
  await page.keyboard.press('Escape')
  await expect(titles(page)).toHaveText(['Buy milk'])
  await page.getByTestId('task-row').getByText('Buy milk').click()
  await page.getByLabel('Task title').fill('   ')
  await page.keyboard.press('Enter')
  await expect(titles(page)).toHaveText(['Buy milk'])
})

test('a habit with a length gets a time slot and is ticked from the timeline', async ({ page }) => {
  await nav(page, 'Habits')
  await page.getByLabel('New habit…').fill('Gym')
  await page.getByLabel('New habit…').press('Enter')
  await page.getByLabel('Length of Gym').selectOption('60')

  await nav(page, 'Today')
  await page.getByRole('button', { name: 'Give Gym a time' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Gym')
  await dialog.getByLabel('Start').fill('19:00')
  await expect(dialog.getByTestId('block-range')).toHaveText('19:00 to 20:00')
  await dialog.getByRole('button', { name: 'Save' }).click()

  const block = page.getByTestId('block')
  await expect(block).toContainText('Gym')
  await expect(block).toContainText('19:00–20:00')
  await expect(page.getByTestId('habit-row')).toContainText('19:00–20:00')

  // Ticking it on the timeline ticks the habit.
  await block.getByRole('checkbox', { name: 'Gym' }).click()
  await expect(page.getByText('Habits · 1/1')).toBeVisible()

  // The slot chip reopens the same block; removing it leaves the habit ticked.
  await page.getByRole('button', { name: 'Change the time of Gym' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByTestId('block')).toHaveCount(0)
  await expect(page.getByText('Habits · 1/1')).toBeVisible()
})

test('a habit dragged onto the schedule lands at that time', async ({ page }) => {
  await nav(page, 'Habits')
  await page.getByLabel('New habit…').fill('Stretch')
  await page.getByLabel('New habit…').press('Enter')
  await nav(page, 'Today')
  const timeline = page.getByTestId('timeline')
  await timeline.evaluate((el) => el.scrollTo({ top: 0 }))
  await page.getByTestId('habit-row').dragTo(timeline, { targetPosition: { x: 200, y: 52 * 2 + 4 } })
  await expect(page.getByTestId('block')).toContainText('Stretch')
  await expect(page.getByTestId('block')).toContainText('02:00–02:30')
})

test('a habit with a daily number is done when the number is reached', async ({ page }) => {
  await nav(page, 'Habits')
  await page.getByLabel('New habit…').fill('Questions')
  await page.getByLabel('New habit…').press('Enter')
  await page.getByLabel('Daily number for Questions').fill('40')

  await nav(page, 'Today')
  const count = page.getByLabel('Questions count')
  await count.fill('25')
  await expect(page.getByText('Habits · 0/1')).toBeVisible()
  await expect(page.getByTestId('habit-row')).toContainText('/ 40')
  await count.fill('40')
  await expect(page.getByText('Habits · 1/1')).toBeVisible()
  // Unticking clears the number; ticking logs the whole of it.
  await page.getByRole('checkbox', { name: 'Questions', exact: true }).click()
  await expect(count).toHaveValue('')
  await page.getByRole('checkbox', { name: 'Questions', exact: true }).click()
  await expect(count).toHaveValue('40')
})

test('a deleted task can be restored from Settings after the Undo has gone', async ({ page }) => {
  await capture(page, 'Renew passport today')
  await page.getByRole('button', { name: 'Details for Renew passport' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByTestId('toast').getByRole('button', { name: 'Dismiss' }).click()
  await expect(page.getByTestId('task-row')).toHaveCount(0)

  await nav(page, 'Settings')
  const trash = page.getByLabel('Recently deleted')
  await expect(trash.getByTestId('trash-item')).toContainText('Renew passport')
  await trash.getByRole('button', { name: 'Restore Renew passport' }).click()
  await expect(trash.getByText('Nothing deleted in the last 30 days.')).toBeVisible()

  await nav(page, 'Today')
  await expect(page.getByTestId('task-row')).toContainText('Renew passport')
})
