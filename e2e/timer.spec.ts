import { expect, test, type Page } from '@playwright/test'

const capture = async (page: Page, text: string) => {
  const input = page.getByLabel('Quick capture')
  await input.fill(text)
  await input.press('Enter')
  await expect(input).toHaveValue('')
}

const open = (page: Page) => page.getByRole('button', { name: 'Timer', exact: true }).click()
const minutes = (page: Page) => page.getByLabel('Minutes')
const start = (page: Page) => page.getByRole('button', { name: /^Start/ })
const bar = (page: Page) => page.getByTestId('focus-bar')
const close = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

/**
 * A countdown reading, give or take a few seconds: the page's clock keeps
 * running between steps, so an exact second would fail on a slow run.
 */
const near = (mmss: string) => {
  const [m, s] = mmss.split(':').map(Number)
  const texts = Array.from({ length: 6 }, (_, i) => {
    const t = m * 60 + s - i
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
  })
  return new RegExp(`^(${texts.join('|')})$`)
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 10, 0) })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

test('a length is set with a preset, by typing, by turning the dial and from the keyboard', async ({ page }) => {
  await open(page)
  await expect(minutes(page)).toHaveValue('25')
  await expect(page.getByTestId('timer-ends')).toHaveText('Ends 10:25')

  await page.getByRole('group', { name: 'Quick lengths' }).getByRole('button', { name: '45' }).click()
  await expect(minutes(page)).toHaveValue('45')
  await expect(start(page)).toHaveText('Start 45 min')

  await minutes(page).fill('7')
  await expect(start(page)).toHaveText('Start 7 min')
  // Nothing longer than three hours.
  await minutes(page).fill('999')
  await expect(start(page)).toHaveText('Start 3 h')
  await minutes(page).fill('45')

  // Turn the dial: press at six o'clock (30), round to nine (45), on past twelve to three (an hour and a quarter).
  const dial = page.getByRole('slider', { name: 'Timer length' })
  const box = (await dial.boundingBox())!
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  const r = (box.width / 2) * 0.8
  const at = (deg: number) => [cx + r * Math.sin((deg * Math.PI) / 180), cy - r * Math.cos((deg * Math.PI) / 180)] as const
  await page.mouse.move(...at(180))
  await page.mouse.down()
  await expect(minutes(page)).toHaveValue('30')
  for (let deg = 190; deg <= 270; deg += 10) await page.mouse.move(...at(deg))
  await expect(minutes(page)).toHaveValue('45')
  for (let deg = 280; deg <= 450; deg += 10) await page.mouse.move(...at(deg))
  await page.mouse.up()
  await expect(minutes(page)).toHaveValue('75')
  await expect(page.getByText('1 h 15 min', { exact: true })).toBeVisible()
  await expect(dial).toHaveAttribute('aria-valuenow', '75')

  await dial.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('PageUp')
  await expect(minutes(page)).toHaveValue('81')
})

test('a timer on its own counts down, pauses, takes more time and rings until answered', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await open(page)
  await page.getByRole('group', { name: 'Quick lengths' }).getByRole('button', { name: '5', exact: true }).click()
  await page.getByLabel('What the timer is for').fill('Reading')
  await start(page).click()

  // The sheet turns into the countdown, and the bar appears under the page.
  await expect(page.getByTestId('timer-big')).toHaveText(near('05:00'))
  await expect(bar(page).getByRole('timer')).toHaveText(near('05:00'))
  await expect(bar(page)).toContainText('Reading')
  await close(page)
  await expect(page).toHaveTitle(/^0[45]:\d\d · Reading$/)

  await bar(page).getByRole('button', { name: 'Pause timer' }).click()
  await page.clock.runFor('02:00')
  await expect(bar(page).getByRole('timer')).toHaveText(near('05:00'))
  await expect(bar(page)).toContainText('paused')
  await bar(page).getByRole('button', { name: 'Resume timer' }).click()
  await bar(page).getByRole('button', { name: 'Add 5 minutes' }).click()
  await expect(bar(page).getByRole('timer')).toHaveText(near('10:00'))

  await page.clock.runFor('10:01')
  const done = page.getByRole('dialog', { name: 'Time’s up' })
  await expect(done).toContainText('10 min · Reading')
  await expect(bar(page)).toHaveCount(0)
  await expect(page).toHaveTitle('Tempo')

  await done.getByRole('button', { name: 'Done' }).click()
  await expect(done).toHaveCount(0)
  expect(errors).toEqual([])
})

test('a timer for a task logs its time on the task, and survives a reload', async ({ page }) => {
  await capture(page, 'Deep work')
  await page.getByRole('button', { name: 'Details for Deep work' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Focus' }).click()
  await expect(page.getByRole('dialog', { name: 'Timer' })).toContainText('Deep work')
  await start(page).click()
  await page.clock.runFor('10:00')
  await page.reload()
  const about15 = near('15:00')
  await expect(bar(page).getByRole('timer')).toHaveText(about15)

  // Pressing the bar opens the full countdown.
  await bar(page).getByRole('button', { name: 'Deep work' }).click()
  await expect(page.getByTestId('timer-big')).toHaveText(about15)
  await page.getByRole('dialog').getByRole('button', { name: '+5 min' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Stop' }).click()
  await expect(bar(page)).toHaveCount(0)
  await expect(page.getByTestId('task-row')).toContainText('⏱ 10m')
})

test('a break is offered after the timer, then the next round', async ({ page }) => {
  await open(page)
  await page.getByRole('group', { name: 'Break after' }).getByRole('button', { name: '5', exact: true }).click()
  await start(page).click()
  await expect(page.getByTestId('timer-then')).toHaveText('Then, if you like, a 5 min break')
  await close(page)

  await page.clock.runFor('25:01')
  await page.getByRole('dialog', { name: 'Time’s up' }).getByRole('button', { name: 'Start 5 min break' }).click()
  await expect(bar(page)).toContainText('Break')
  await expect(bar(page).getByRole('timer')).toHaveText(near('05:00'))

  await page.clock.runFor('05:01')
  await page.getByRole('dialog', { name: 'Break over' }).getByRole('button', { name: 'Start round 2 · 25 min' }).click()
  await expect(bar(page)).toContainText('round 2')
  await expect(bar(page).getByRole('timer')).toHaveText(near('25:00'))

  // The break is remembered for the next timer.
  await bar(page).getByRole('button', { name: 'Stop' }).click()
  await open(page)
  await expect(page.getByRole('group', { name: 'Break after' }).getByRole('button', { name: '5', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('rounds carry on by themselves when asked to', async ({ page }) => {
  await open(page)
  await page.getByRole('group', { name: 'Break after' }).getByRole('button', { name: '10', exact: true }).click()
  await page.getByLabel('Keep going in rounds, without asking').check()
  await start(page).click()
  await close(page)

  await page.clock.runFor('25:01')
  await expect(page.getByTestId('toast')).toContainText('Round 1 done. 10 min break started.')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(bar(page)).toContainText('Break')

  await page.clock.runFor('10:00')
  await expect(page.getByTestId('toast')).toContainText('Break over. Round 2 started.')
  await expect(bar(page)).toContainText('round 2')
})

test('a timer that ran out while Tempo was closed is reported, not rung', async ({ page }) => {
  await open(page)
  await start(page).click()
  await close(page)
  // As if the laptop lid was shut for forty minutes.
  await page.clock.fastForward('40:00')
  const done = page.getByRole('dialog', { name: 'Timer finished' })
  await expect(done).toContainText('ended at 10:25, while Tempo was closed.')
  await done.getByRole('button', { name: 'Done' }).click()
  await expect(bar(page)).toHaveCount(0)
})

test('the timer sound can be turned off and tried in Settings', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click()
  await page.getByRole('button', { name: 'Play it' }).click()
  await page.getByRole('button', { name: 'Turn off the timer sound' }).click()
  await expect(page.getByRole('button', { name: 'Turn on the timer sound' })).toHaveText('Sound off')
})

test('a running timer is a block on the calendar that follows the timer', async ({ page }) => {
  await open(page)
  await page.getByRole('group', { name: 'Quick lengths' }).getByRole('button', { name: '15', exact: true }).click()
  await page.getByLabel('What the timer is for').fill('Study cardio')
  await start(page).click()
  await close(page)

  const block = page.getByTestId('block')
  await expect(block).toHaveCount(1)
  await expect(block).toContainText('Study cardio')
  await expect(block).toContainText('10:00–10:15')
  await expect(block).toHaveAttribute('data-live', 'true')

  await bar(page).getByRole('button', { name: 'Add 5 minutes' }).click()
  await expect(block).toContainText('10:00–10:20')

  await page.clock.runFor('08:00')
  await bar(page).getByRole('button', { name: 'Stop' }).click()
  await expect(block).toContainText('10:00–10:08')
  await expect(block).not.toHaveAttribute('data-live')
})

test('a length of your own becomes a quick button next time', async ({ page }) => {
  const quick = page.getByRole('group', { name: 'Quick lengths' })
  await open(page)
  await expect(quick.getByRole('button')).toHaveText(['5', '15', '25', '45', '60', '90'])
  await minutes(page).fill('40')
  await start(page).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Stop' }).click()

  await open(page)
  await expect(quick.getByRole('button')).toHaveText(['5', '15', '25', '40', '45', '60', '90'])
  await expect(quick.getByRole('button', { name: '40', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await quick.getByRole('button', { name: '15', exact: true }).click()
  await quick.getByRole('button', { name: '40', exact: true }).click()
  await expect(start(page)).toHaveText(/Start 40 min/)
})

test('stopping early on a planned block offers to trim it, and the trim can be undone', async ({ page }) => {
  await capture(page, 'Essay 10am 1h')
  const block = page.getByTestId('block')
  await expect(block).toContainText('10:00–11:00')

  await page.getByRole('button', { name: 'Details for Essay' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Focus' }).click()
  await start(page).click()
  await close(page)
  await page.clock.runFor('20:00')
  await bar(page).getByRole('button', { name: 'Stop' }).click()

  // A planned block is left alone until asked.
  await expect(block).toContainText('10:00–11:00')
  const toast = page.getByTestId('toast')
  await expect(toast).toContainText('Stopped with 40m of the block left')
  await toast.getByRole('button', { name: 'Trim block' }).click()
  await expect(block).toContainText('10:00–10:20')
  await expect(toast).toContainText('Block trimmed to 20m')
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(block).toContainText('10:00–11:00')
})

test('a name given to a timer is suggested the next time', async ({ page }) => {
  const names = page.getByTestId('timer-labels').locator('option')
  await open(page)
  await expect(names).toHaveCount(0)
  await page.getByLabel('What the timer is for').fill('Study cardio')
  await start(page).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Stop' }).click()

  await open(page)
  await page.getByLabel('What the timer is for').fill('Anki')
  await start(page).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Stop' }).click()

  await open(page)
  await expect(page.getByLabel('What the timer is for')).toHaveValue('')
  await expect(names).toHaveCount(2)
  await expect(names.first()).toHaveAttribute('value', 'Anki')
  await expect(names.last()).toHaveAttribute('value', 'Study cardio')
})
