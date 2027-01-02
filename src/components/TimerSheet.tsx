import { useEffect, useRef, useState, type FormEvent } from 'react'
import { unlockAudio } from '../lib/alarm'
import { lengthText, PRESETS, quickLengths, remember, rememberLabel } from '../lib/dial'
import { clock, MAX_TIMER_MIN, nextPhase, remainingMs, stopTimer, timerName, useFocus, type Session } from '../lib/focus'
import { requestNotifications } from '../lib/notify'
import { sessionOf, useStore } from '../lib/store'
import { useNow } from '../lib/useTimer'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { TimerDial } from './TimerDial'

const BREAKS = [0, 5, 10, 15]

const chip = (on: boolean) =>
  `cursor-pointer rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
    on
      ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
      : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
  }`

const hhmm = (ms: number) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** The minutes in the middle of the dial: type an exact number, or watch it follow the dial. */
function Minutes({ value, onChange, now }: { value: number; onChange: (m: number) => void; now: number }) {
  const [typing, setTyping] = useState<string | null>(null)
  const ref = useRef<HTMLInputElement>(null)

  // A small pop each time the dial lands on a new number.
  useEffect(() => {
    if (document.activeElement === ref.current) return
    ref.current?.animate?.([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'ease-out' })
  }, [value])

  return (
    <>
      <input
        ref={ref}
        aria-label="Minutes"
        inputMode="numeric"
        className="w-full rounded-lg bg-transparent text-center text-6xl font-semibold tracking-tight tabular-nums outline-none focus:bg-zinc-100 focus-visible:outline-none dark:focus:bg-zinc-800"
        value={typing ?? String(value)}
        onFocus={(e) => {
          setTyping(String(value))
          e.currentTarget.select()
        }}
        onBlur={() => setTyping(null)}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 3)
          setTyping(digits)
          if (digits && Number(digits) >= 1) onChange(Math.min(MAX_TIMER_MIN, Number(digits)))
        }}
      />
      <span className="text-sm font-medium text-zinc-500">{value >= 60 ? lengthText(value) : 'minutes'}</span>
      <span className="mt-1 text-xs text-zinc-400" data-testid="timer-ends">
        Ends {hhmm(now + value * 60_000)}
      </span>
    </>
  )
}

/** The countdown in the middle of the dial. */
function Countdown({ session, name, now }: { session: Session; name: string; now: number }) {
  const rounds = session.repeat || session.round > 1
  return (
    <div className="timer-swap flex w-full flex-col items-center">
      <span className={`text-xs font-semibold tracking-wide uppercase ${session.kind === 'break' ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
        {session.kind === 'break' ? 'Break' : rounds ? `Round ${session.round}` : 'Focus'}
      </span>
      <span className={`text-5xl font-semibold tracking-tight tabular-nums ${session.pausedAt ? 'timer-blink' : ''}`} data-testid="timer-big">
        {clock(remainingMs(session, now))}
      </span>
      <span className="mt-1 max-w-full truncate text-sm text-zinc-500">{session.pausedAt ? 'Paused' : name}</span>
    </div>
  )
}

/**
 * Sets a timer on the dial, then becomes the countdown: the ring that was
 * wound is the ring that drains.
 */
export function TimerSheet({ taskId, onClose }: { taskId?: string; onClose: () => void }) {
  const session = useFocus((s) => s.session)
  const { start, pause, resume, extend } = useFocus()
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const tasks = useStore((s) => s.data.tasks)

  const [forTask, setForTask] = useState<string | null>(taskId && tasks[taskId] ? taskId : null)
  /** A planned study session is timed for its own length, not the usual one. */
  const [own] = useState(() => (forTask && settings.studyMode && sessionOf(forTask) ? tasks[forTask]?.estimate_min : null) ?? null)
  const [minutes, setMinutes] = useState(() => Math.min(MAX_TIMER_MIN, own ?? settings.focusMin))
  const [label, setLabel] = useState('')
  const [breakMin, setBreakMin] = useState(settings.breakMin)
  const [repeat, setRepeat] = useState(settings.repeatRounds)
  const now = useNow(true)

  const begin = (e: FormEvent) => {
    e.preventDefault()
    // Both need a click to be allowed, and this is the one.
    unlockAudio()
    void requestNotifications()
    // A planned study session's own length is not a habit of the user's, so it is not remembered.
    const chosen = own === null || minutes !== own
    setSettings({
      breakMin,
      repeatRounds: repeat,
      ...(forTask ? {} : { recentLabels: rememberLabel(settings.recentLabels, label) }),
      ...(chosen ? { focusMin: minutes, recentTimers: remember(settings.recentTimers, minutes) } : {}),
    })
    start({ durationMin: minutes, taskId: forTask, label, breakMin, repeat: breakMin > 0 && repeat })
  }

  const following = session && nextPhase(session)
  const tone = session?.kind ?? 'focus'

  return (
    <Modal title="Timer" compact onClose={onClose}>
      <div className="-mr-7 flex flex-col items-center gap-4 pt-2">
        <TimerDial
          tone={tone}
          value={session ? session.durationMin : minutes}
          onChange={session ? undefined : setMinutes}
          left={session ? remainingMs(session, now) / (session.durationMin * 60_000) : undefined}
          paused={Boolean(session?.pausedAt)}
        >
          {session ? <Countdown session={session} name={timerName(session, tasks)} now={now} /> : <Minutes value={minutes} onChange={setMinutes} now={now} />}
        </TimerDial>

        {session ? (
          <div className="timer-swap flex w-full flex-col items-center gap-3 pb-1">
            <p className="h-4 text-xs text-zinc-500" data-testid="timer-then">
              {following
                ? `${session.repeat ? 'Then' : 'Then, if you like,'} ${following.kind === 'break' ? `a ${following.durationMin} min break` : `round ${following.round} · ${following.durationMin} min`}`
                : ''}
            </p>
            <div className="flex w-full max-w-xs gap-2">
              {session.pausedAt ? (
                <button className="btn btn-primary h-11 flex-1" onClick={() => resume()}>
                  <Icon name="play" size={16} />
                  Resume
                </button>
              ) : (
                <button className="btn h-11 flex-1" onClick={() => pause()}>
                  <Icon name="pause" size={16} />
                  Pause
                </button>
              )}
              <button className="btn h-11 flex-1" onClick={() => extend(5)}>
                +5 min
              </button>
              <button
                className="btn btn-danger h-11 flex-1"
                onClick={() => {
                  stopTimer()
                  onClose()
                }}
              >
                <Icon name="stop" size={16} />
                Stop
              </button>
            </div>
          </div>
        ) : (
          <form className="flex w-full flex-col items-center gap-4" onSubmit={begin}>
            <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Quick lengths">
              {quickLengths(settings.recentTimers).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={minutes === m}
                  className={chip(minutes === m)}
                  data-recent={PRESETS.includes(m) ? undefined : true}
                  title={PRESETS.includes(m) ? undefined : 'A length you used recently'}
                  onClick={() => setMinutes(m)}
                >
                  {m}
                </button>
              ))}
            </div>

            {forTask ? (
              <div className="flex max-w-full items-center gap-2 text-sm">
                <span className="text-zinc-500">For</span>
                <span className="chip max-w-64 truncate py-1 text-sm">{tasks[forTask]?.title}</span>
                <button type="button" className="btn btn-ghost h-7 w-7 px-0 text-zinc-500" onClick={() => setForTask(null)} aria-label="Time it without the task">
                  <Icon name="x" size={14} />
                </button>
              </div>
            ) : (
              <>
                <input
                  className="input max-w-xs text-center"
                  aria-label="What the timer is for"
                  placeholder="What for? (optional)"
                  list="timer-labels"
                  autoComplete="off"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
                {/* Names used lately, offered as the field is typed in. */}
                <datalist id="timer-labels" data-testid="timer-labels">
                  {settings.recentLabels.map((l) => (
                    <option key={l} value={l} />
                  ))}
                </datalist>
              </>
            )}

            <div className="flex flex-col items-center gap-2">
              <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Break after">
                <span className="mr-1 text-sm text-zinc-500">Break</span>
                {BREAKS.map((m) => (
                  <button key={m} type="button" aria-pressed={breakMin === m} className={chip(breakMin === m)} onClick={() => setBreakMin(m)}>
                    {m || 'None'}
                  </button>
                ))}
                <span className="ml-1 text-sm text-zinc-500">min after</span>
              </div>
              {breakMin > 0 && (
                <label className="timer-swap flex cursor-pointer items-center gap-2 text-sm text-zinc-600 dark:text-zinc-300">
                  <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
                  Keep going in rounds, without asking
                </label>
              )}
            </div>

            <button type="submit" className="btn btn-primary h-12 w-full max-w-xs text-base">
              <Icon name="play" size={16} />
              Start {lengthText(minutes)}
            </button>
          </form>
        )}
      </div>
    </Modal>
  )
}
