import { useEffect, useState } from 'react'
import { chime, startAlarm, stopAlarm, unlockAudio } from './alarm'
import { clock, endsAt, remainingMs, timerName, timerNote, useFocus } from './focus'
import { notify } from './notify'
import { useStore } from './store'
import { clearServerTimer, setServerTimer } from './timerPush'
import { useToast } from './undo'

/** The current time, refreshed every second while `active`. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!active) return
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [active])
  return now
}

/**
 * Runs the timer for the whole app: ends it on time, rings, notifies, shows
 * the countdown in the tab title, and tells the server when it ends so a
 * closed page still gets a push. Mounted once.
 */
export function useTimer(): void {
  const session = useFocus((s) => s.session)
  const done = useFocus((s) => s.done)
  const finish = useFocus((s) => s.finish)
  const name = useStore((s) => (session ? timerName(session, s.data.tasks) : ''))

  // End on time. One long timeout, not a ticking interval: browsers slow
  // repeating timers in background tabs to as little as once a minute, but
  // let a single one fire when it is due. Coming back to the tab checks too.
  useEffect(() => {
    if (!session) return
    const check = () => {
      if (remainingMs(session, Date.now()) <= 0) finish()
    }
    check()
    const end = endsAt(session)
    const timeout = end === null ? undefined : setTimeout(check, Math.max(0, end - Date.now()) + 30)
    const interval = setInterval(check, 1000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      clearTimeout(timeout)
      clearInterval(interval)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [session, finish])

  // The server's copy of when it ends. Removed when the timer pauses, stops or
  // rings here, which is how a page that rang keeps the push from following.
  const id = session?.id
  const end = session ? endsAt(session) : null
  useEffect(() => {
    const s = useFocus.getState().session
    if (!s || !id || end === null) return
    const { title, body } = timerNote(s, name)
    setServerTimer({ id, ends_at: new Date(end).toISOString(), title, body })
    return () => clearServerTimer(id)
  }, [id, end, name])

  // Ring. A timer that carried on by itself gets one chime; one that waits for
  // an answer rings until it has one.
  useEffect(() => {
    if (!done || done.missed) return
    const { settings, data } = useStore.getState()
    const note = timerNote(done.session, timerName(done.session, data.tasks))
    if (settings.alarmSound) (done.auto ? chime : startAlarm)()
    if (document.hidden) void notify(note.title, note.body, note.tag)
    if (done.auto) {
      const next = useFocus.getState().session
      useToast.getState().show(
        done.session.kind === 'focus'
          ? `Round ${done.session.round} done. ${next?.durationMin} min break started.`
          : `Break over. Round ${next?.round} started.`,
      )
    }
    return stopAlarm
  }, [done])

  // Sound may only start after a click or key press in this page. A timer
  // carried over a reload has had none yet, so take the first one that comes.
  const running = session !== null
  useEffect(() => {
    if (!running) return
    window.addEventListener('pointerdown', unlockAudio)
    window.addEventListener('keydown', unlockAudio)
    return () => {
      window.removeEventListener('pointerdown', unlockAudio)
      window.removeEventListener('keydown', unlockAudio)
    }
  }, [running])

  // Countdown in the tab title, so it shows while working in another tab.
  const now = useNow(running)
  const title = session ? `${clock(remainingMs(session, now))}${session.pausedAt ? ' (paused)' : ''} · ${name}` : null
  useEffect(() => {
    document.title = title ?? 'Tempo'
  }, [title])
}
