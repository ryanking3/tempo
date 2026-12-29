import { useEffect } from 'react'
import { nowMinutes, todayISO } from './dates'
import { notify } from './notify'
import { dueReminders } from './reminders'
import { live, useStore } from './store'

const KEY = 'tempo:fired'

const loadFired = (date: string): Set<string> => {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]
    // Keys start with their date, so older days drop out here.
    return new Set(all.filter((k) => k.startsWith(date)))
  } catch {
    return new Set()
  }
}

/**
 * Fires reminders while the app is open. A device with a server push
 * subscription skips this, since the server sends the same reminders.
 */
export function useReminders(): void {
  const enabled = useStore((s) => s.settings.reminders && !s.settings.pushActive)
  useEffect(() => {
    if (!enabled) return
    const check = () => {
      const { data, settings } = useStore.getState()
      const date = todayISO()
      const fired = loadFired(date)
      const due = dueReminders({
        blocks: live(data.blocks),
        tasks: data.tasks,
        habits: data.habits,
        date,
        nowMin: nowMinutes(),
        leadMin: settings.leadMin,
        morningMin: settings.morningMin,
        eveningMin: settings.eveningMin,
        fired,
      })
      if (!due.length) return
      for (const r of due) {
        fired.add(r.key)
        void notify(r.title, r.body, r.key)
      }
      localStorage.setItem(KEY, JSON.stringify([...fired]))
    }
    check()
    const timer = setInterval(check, 20_000)
    return () => clearInterval(timer)
  }, [enabled])
}
