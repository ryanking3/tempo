import { clock, remainingMs, stopTimer, timerName, useFocus } from '../lib/focus'
import { useStore } from '../lib/store'
import { useUi } from '../lib/ui'
import { useNow } from '../lib/useTimer'
import { Icon } from './Icon'

/** The running timer, always in reach under the page. Opens the full timer when pressed. */
export function FocusBar() {
  const session = useFocus((s) => s.session)
  const { pause, resume, extend } = useFocus()
  const name = useStore((s) => (session ? timerName(session, s.data.tasks) : ''))
  const setTiming = useUi((s) => s.setTiming)
  const now = useNow(session !== null)

  if (!session) return null
  // Never show more than the session length: `now` can lag a frame behind a new session.
  const left = remainingMs(session, Math.max(now, session.startedAt))
  const progress = 1 - left / (session.durationMin * 60_000)
  const rest = session.kind === 'break'
  const open = () => setTiming({})

  return (
    <div
      className={`timer-rise relative flex items-center gap-2 border-t border-zinc-200 px-4 py-2 dark:border-zinc-800 ${
        rest ? 'bg-emerald-50 dark:bg-emerald-950' : 'bg-indigo-50 dark:bg-indigo-950'
      }`}
      data-testid="focus-bar"
    >
      <div
        className={`absolute top-0 left-0 h-0.5 transition-[width] duration-1000 ease-linear ${rest ? 'bg-emerald-500' : 'bg-indigo-500'}`}
        style={{ width: `${Math.max(0, Math.min(100, progress * 100))}%` }}
      />
      <span className={`cursor-pointer text-lg font-semibold tabular-nums ${session.pausedAt ? 'timer-blink' : ''}`} role="timer" onClick={open}>
        {clock(left)}
      </span>
      <button className="min-w-0 flex-1 cursor-pointer truncate text-left text-sm" onClick={open} title="Open the timer">
        {name}
        {(session.repeat || session.round > 1) && !rest && <span className="text-zinc-500"> · round {session.round}</span>}
        {session.pausedAt && <span className="text-zinc-500"> · paused</span>}
      </button>
      {session.pausedAt ? (
        <button className="btn h-9 w-9 px-0" onClick={() => resume()} aria-label="Resume timer" title="Resume">
          <Icon name="play" size={15} />
        </button>
      ) : (
        <button className="btn h-9 w-9 px-0" onClick={() => pause()} aria-label="Pause timer" title="Pause">
          <Icon name="pause" size={15} />
        </button>
      )}
      <button className="btn h-9 px-2 tabular-nums" onClick={() => extend(5)} aria-label="Add 5 minutes" title="Add 5 minutes">
        +5
      </button>
      <button className="btn h-9" onClick={() => stopTimer()}>
        Stop
      </button>
    </div>
  )
}
