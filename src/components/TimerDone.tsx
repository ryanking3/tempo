import { lengthText } from '../lib/dial'
import { nextPhase, timerName, timerNote, useFocus } from '../lib/focus'
import { useStore } from '../lib/store'
import { useTimer } from '../lib/useTimer'
import { Icon } from './Icon'
import { Modal } from './Modal'

const hhmm = (ms: number) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/**
 * Runs the timer for the app, and shows "time's up" when one ends and waits
 * for an answer. Mounted once, last, so the card sits above everything.
 */
export function TimerHost() {
  useTimer()
  const done = useFocus((s) => s.done)
  const { dismiss, again, next } = useFocus()
  const tasks = useStore((s) => s.data.tasks)
  if (!done || done.auto) return null

  const { session, missed } = done
  const name = timerName(session, tasks)
  const note = timerNote(session, name)
  const following = nextPhase(session)
  const rest = session.kind === 'break'
  const ring = rest ? 'bg-emerald-500' : 'bg-indigo-500'

  return (
    <Modal title={missed ? 'Timer finished' : note.title} compact onClose={dismiss}>
      <div className="-mr-7 flex flex-col items-center gap-4 pt-4 pb-1 text-center" data-testid="timer-done">
        <div className="relative flex h-28 w-28 items-center justify-center">
          {!missed &&
            [0, 0.7, 1.4].map((delay) => (
              <span key={delay} className={`timer-ripple absolute inset-6 rounded-full ${ring}`} style={{ animationDelay: `${delay}s` }} />
            ))}
          <span className={`relative flex h-16 w-16 items-center justify-center rounded-full text-white shadow-lg ${ring}`}>
            <Icon name={missed ? 'check' : 'bell'} size={30} className={missed ? '' : 'timer-bell'} />
          </span>
        </div>
        <div>
          <h2 className="text-xl font-semibold">{missed ? 'Timer finished' : note.title}</h2>
          <p className="mt-1 text-sm text-zinc-500">
            {missed ? `${rest ? 'Your break' : note.body} ended at ${hhmm(done.at)}, while Tempo was closed.` : note.body}
          </p>
        </div>
        <div className="flex w-full max-w-xs flex-col gap-2">
          {following && (
            <button className="btn btn-primary h-12 text-base" onClick={() => next()}>
              <Icon name={following.kind === 'break' ? 'coffee' : 'play'} size={16} />
              {following.kind === 'break' ? `Start ${lengthText(following.durationMin)} break` : `Start round ${following.round} · ${lengthText(following.durationMin)}`}
            </button>
          )}
          <div className="flex gap-2">
            <button className="btn h-11 flex-1" onClick={() => again(5)}>
              +5 min
            </button>
            <button className={`btn h-11 flex-1 ${following ? '' : 'btn-primary'}`} onClick={dismiss}>
              Done
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
