/** Sideways travel, in pixels, past which lifting the finger does the action. */
export const SWIPE_COMMIT = 72
/** Travel before a touch counts as a swipe or a scroll. */
const SLOP = 10

/** Which way a touch is going once it has moved far enough to tell; null before that. */
export function swipeAxis(dx: number, dy: number): 'x' | 'y' | null {
  if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return null
  return Math.abs(dx) > Math.abs(dy) * 1.5 ? 'x' : 'y'
}

export type SwipeAction = 'complete' | 'tomorrow'

/** What a swipe does when released: right completes, left moves to tomorrow. */
export function swipeAction(dx: number, done: boolean): SwipeAction | null {
  if (dx >= SWIPE_COMMIT) return 'complete'
  // A finished task has nothing to put off.
  if (dx <= -SWIPE_COMMIT && !done) return 'tomorrow'
  return null
}
