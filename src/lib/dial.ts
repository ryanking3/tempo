/** Geometry of the timer dial: one turn is an hour, like a kitchen timer. */

export const MIN_PER_TURN = 60
const DEG_PER_MIN = 360 / MIN_PER_TURN

/** Degrees clockwise from twelve o'clock, 0 to 360, of a point around a centre. */
export function angleOf(x: number, y: number, cx: number, cy: number): number {
  const deg = (Math.atan2(x - cx, cy - y) * 180) / Math.PI
  return (deg + 360) % 360
}

/**
 * Minutes after turning the dial from one angle to another. The short way
 * round is taken, so crossing twelve adds or removes a whole hour naturally.
 */
export function turn(minutes: number, fromDeg: number, toDeg: number, max: number): number {
  let delta = toDeg - fromDeg
  if (delta > 180) delta -= 360
  if (delta < -180) delta += 360
  return Math.max(0, Math.min(max, minutes + delta / DEG_PER_MIN))
}

/**
 * Minutes for a press at an angle: the reading on the lap nearest the current
 * value, so pressing just past twelve on a 58-minute dial means 61, not 1.
 */
export function pressAt(current: number, deg: number, max: number): number {
  const within = deg / DEG_PER_MIN
  const lap = Math.floor(current / MIN_PER_TURN)
  const options = [lap - 1, lap, lap + 1].map((k) => k * MIN_PER_TURN + within).filter((m) => m >= 0 && m <= max)
  if (!options.length) return Math.max(0, Math.min(max, within))
  return options.reduce((best, m) => (Math.abs(m - current) < Math.abs(best - current) ? m : best))
}

/** Whole minutes a turned dial settles on; never under one. */
export function snap(minutes: number, max: number): number {
  return Math.max(1, Math.min(max, Math.round(minutes)))
}

/**
 * Minutes a single press settles on: a press is less exact than a turn, so it
 * lands on the nearest five (single minutes below five).
 */
export function snapPress(minutes: number, max: number): number {
  const m = minutes < 5 ? Math.round(minutes) : Math.round(minutes / 5) * 5
  return Math.max(1, Math.min(max, m))
}

/** Degrees the pointer must travel before a press counts as a turn. */
export const TURN_DEG = 4

/** Whole hours already wound, and how far round the current lap is (0 to 1). A full hour reads as a full ring. */
export function laps(minutes: number): { full: number; part: number } {
  if (minutes <= 0) return { full: 0, part: 0 }
  const full = Math.floor(minutes / MIN_PER_TURN)
  const part = (minutes % MIN_PER_TURN) / MIN_PER_TURN
  return part === 0 ? { full: full - 1, part: 1 } : { full, part }
}

/** "25 min", "1 h", "1 h 15 min". */
export function lengthText(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (!h) return `${m} min`
  return m ? `${h} h ${m} min` : `${h} h`
}

/** Lengths with a button of their own on the timer. */
export const PRESETS = [5, 15, 25, 45, 60, 90]
/** How many of the user's own lengths are kept as buttons. */
export const RECENT_KEPT = 3

/** The user's own lengths, newest first, after a timer of `minutes`. A length that has a button already is not kept. */
export function remember(recent: number[], minutes: number, presets = PRESETS): number[] {
  if (presets.includes(minutes)) return recent
  return [minutes, ...recent.filter((m) => m !== minutes)].slice(0, RECENT_KEPT)
}

/** The quick-length buttons: the fixed ones and the user's own, shortest first. */
export function quickLengths(recent: number[], presets = PRESETS): number[] {
  return [...new Set([...presets, ...recent.slice(0, RECENT_KEPT)])].sort((a, b) => a - b)
}

/** How many "what for" names are kept to suggest again. */
export const LABELS_KEPT = 5

/** The names given to timers lately, newest first, after one called `label`. The same name in other capitals counts once. */
export function rememberLabel(recent: string[], label: string): string[] {
  const name = label.trim()
  if (!name) return recent
  return [name, ...recent.filter((l) => l.toLowerCase() !== name.toLowerCase())].slice(0, LABELS_KEPT)
}
