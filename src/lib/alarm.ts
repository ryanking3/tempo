/**
 * The timer's sound, made with Web Audio so there is no file to load. The
 * whole alarm is scheduled on the audio clock up front, so it keeps time in a
 * background tab where page timers are slowed down.
 */

type Ctx = AudioContext

let ctx: Ctx | null = null
/** Volume node of the alarm that is ringing; cutting it stops everything scheduled. */
let ringing: GainNode | null = null

const NOTES = [880, 1108.73, 1318.51] // A5, C#6, E6
const NOTE_GAP = 0.16
const PATTERN_GAP = 2.2
const ALARM_REPEATS = 40 // about a minute and a half

function context(): Ctx | null {
  if (typeof window === 'undefined') return null
  const Make = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Make) return null
  ctx ??= new Make()
  return ctx
}

/** Call from a click or key press: browsers only let sound start after one. */
export function unlockAudio(): void {
  void context()?.resume().catch(() => {})
}

/** One soft bell note at `when` seconds on the audio clock. */
function note(c: Ctx, out: AudioNode, freq: number, when: number): void {
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.exponentialRampToValueAtTime(0.5, when + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.9)
  gain.connect(out)
  for (const [type, mult, level] of [
    ['sine', 1, 1],
    ['triangle', 2, 0.25],
  ] as const) {
    const osc = c.createOscillator()
    const mix = c.createGain()
    osc.type = type
    osc.frequency.value = freq * mult
    mix.gain.value = level
    osc.connect(mix).connect(gain)
    osc.start(when)
    osc.stop(when + 1)
  }
}

function schedule(repeats: number): GainNode | null {
  const c = context()
  if (!c) return null
  void c.resume().catch(() => {})
  const out = c.createGain()
  out.gain.value = 0.6
  out.connect(c.destination)
  const t0 = c.currentTime + 0.05
  for (let r = 0; r < repeats; r++) {
    NOTES.forEach((f, i) => note(c, out, f, t0 + r * PATTERN_GAP + i * NOTE_GAP))
  }
  return out
}

/** A single three-note chime. */
export function chime(): void {
  schedule(1)
}

/** Rings until `stopAlarm`, or for about a minute and a half. */
export function startAlarm(): void {
  stopAlarm()
  ringing = schedule(ALARM_REPEATS)
}

export function stopAlarm(): void {
  if (!ringing) return
  try {
    ringing.gain.cancelScheduledValues(0)
    ringing.gain.value = 0
    ringing.disconnect()
  } catch {
    // Already gone.
  }
  ringing = null
}
