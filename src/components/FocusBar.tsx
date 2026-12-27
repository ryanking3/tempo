import { useEffect, useState } from 'react'
import { remainingMs, useFocus } from '../lib/focus'
import { useStore } from '../lib/store'

const clock = (ms: number): string => {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** Countdown for the running focus session. Ends itself, and logs the time, at zero. */
export function FocusBar() {
  const session = useFocus((s) => s.session)
  const stop = useFocus((s) => s.stop)
  const task = useStore((s) => (session ? s.data.tasks[session.taskId] : undefined))
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    if (!session) return
    const tick = () => {
      const t = Date.now()
      setNow(t)
      if (remainingMs(session, t) <= 0) stop(t)
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [session, stop])

  if (!session) return null
  // Never show more than the session length: `now` can lag a frame behind a new session.
  const left = remainingMs(session, Math.max(now, session.startedAt))
  const progress = 1 - left / (session.durationMin * 60_000)

  return (
    <div className="relative flex items-center gap-3 border-t border-zinc-200 bg-indigo-50 px-4 py-2 dark:border-zinc-800 dark:bg-indigo-950" data-testid="focus-bar">
      <div className="absolute top-0 left-0 h-0.5 bg-indigo-500" style={{ width: `${Math.min(100, progress * 100)}%` }} />
      <span className="text-lg font-semibold tabular-nums" role="timer">
        {clock(left)}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm">{task?.title ?? 'Focus'}</span>
      <button className="btn" onClick={() => stop()}>
        Stop
      </button>
    </div>
  )
}
