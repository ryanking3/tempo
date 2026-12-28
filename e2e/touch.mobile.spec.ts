import { expect, test, type Page } from '@playwright/test'

/**
 * Real touch gestures, sent through the browser's input pipeline: press at the
 * first point, hold, then slide through the rest and lift.
 */
async function touch(page: Page, points: [number, number][], holdMs = 500) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: string, at?: [number, number]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] } as never)
  await send('touchStart', points[0])
  await page.waitForTimeout(holdMs)
  for (const p of points.slice(1)) {
    await send('touchMove', p)
    await page.waitForTimeout(40)
  }
  await send('touchEnd')
}

const capture = async (page: Page, text: string) => {
  const input = page.getByLabel('Quick capture')
  await input.fill(text)
  await input.press('Enter')
  await expect(input).toHaveValue('')
}

const titles = (page: Page) => page.getByTestId('task-row').locator('button.text-left > div:first-child')
const pad = (n: number) => String(n).padStart(2, '0')

// These use the real clock (the hold is a real timer), so they aim at the hour on screen now.
const hour = new Date().getHours()
test.skip(hour >= 22, 'needs room below the current hour on the timeline')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

test('holding a task and dragging it reorders the list by touch', async ({ page }) => {
  for (const t of ['First', 'Second', 'Third']) await capture(page, t)
  await page.getByLabel('Quick capture').blur()
  const rows = page.getByTestId('task-row')
  const third = (await rows.nth(2).boundingBox())!
  const first = (await rows.nth(0).boundingBox())!
  const x = third.x + third.width / 2
  await touch(page, [
    [x, third.y + third.height / 2],
    [x, third.y],
    [x, first.y + first.height],
    [x, first.y + 6],
  ])
  await expect(titles(page)).toHaveText(['Third', 'First', 'Second'])
})

test('a quick swipe over a task scrolls instead of dragging it', async ({ page }) => {
  for (const t of ['First', 'Second', 'Third']) await capture(page, t)
  await page.getByLabel('Quick capture').blur()
  const rows = page.getByTestId('task-row')
  const third = (await rows.nth(2).boundingBox())!
  const first = (await rows.nth(0).boundingBox())!
  const x = third.x + third.width / 2
  await touch(page, [[x, third.y + 10], [x, first.y + 30], [x, first.y + 6]], 0)
  await expect(titles(page)).toHaveText(['First', 'Second', 'Third'])
  await expect(page.locator('[data-drag-ghost]')).toHaveCount(0)
})

test('an untimed task is held and dragged onto the timeline by touch', async ({ page }) => {
  await capture(page, 'Review pull requests')
  await page.getByRole('tab', { name: 'timeline' }).click()
  const chip = page.getByLabel('Not on the timeline').getByRole('button', { name: 'Review pull requests' })
  const from = (await chip.boundingBox())!
  const row = (await page.getByTestId('timeline').locator(`[data-hour="${hour}"]`).boundingBox())!
  const to: [number, number] = [row.x + row.width / 2, row.y + 2]
  await touch(page, [
    [from.x + from.width / 2, from.y + from.height / 2],
    [from.x + from.width / 2, from.y + from.height + 20],
    [to[0], to[1] - 20],
    to,
  ])
  const block = page.getByTestId('block')
  await expect(block).toContainText('Review pull requests')
  await expect(block).toContainText(`${pad(hour)}:00–${pad(hour)}:30`)
  await expect(page.getByLabel('Not on the timeline')).toHaveCount(0)
  // The lift did not count as a tap: no time picker opened.
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('holding empty space on the timeline and dragging draws a block by touch', async ({ page }) => {
  await page.getByRole('tab', { name: 'timeline' }).click()
  const row = (await page.getByTestId('timeline').locator(`[data-hour="${hour}"]`).boundingBox())!
  const x = row.x + row.width / 2
  await touch(page, [
    [x, row.y + 2],
    [x, row.y + 30],
    [x, row.y + 53],
  ])
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByTestId('block-range')).toHaveText(`${pad(hour)}:00 to ${pad(hour + 1)}:00`)
  await dialog.getByLabel('Label').fill('Walk')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByTestId('block')).toContainText('Walk')
})
