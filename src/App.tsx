import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState } from 'react'
import { FocusBar } from './components/FocusBar'
import { PlanDay } from './components/PlanDay'
import { QuickCapture } from './components/QuickCapture'
import { ReviewDay } from './components/ReviewDay'
import { SetPassword } from './components/SetPassword'
import { SignIn } from './components/SignIn'
import { TaskEditor } from './components/TaskEditor'
import { seedIfEmpty, useStore } from './lib/store'
import { arrivedToSetPassword, supabase } from './lib/supabase'
import { startSync, stopSync } from './lib/sync'
import { useAreas, useTasks, useUi, type View } from './lib/ui'
import { useReminders } from './lib/useReminders'
import { AreasView } from './views/AreasView'
import { HabitsView } from './views/HabitsView'
import { InboxView } from './views/InboxView'
import { SettingsView } from './views/SettingsView'
import { TodayView } from './views/TodayView'
import { UpcomingView } from './views/UpcomingView'

const NAV: { view: View; label: string; icon: string }[] = [
  { view: 'today', label: 'Today', icon: '☀' },
  { view: 'inbox', label: 'Inbox', icon: '⬇' },
  { view: 'upcoming', label: 'Upcoming', icon: '▦' },
  { view: 'habits', label: 'Habits', icon: '✓' },
  { view: 'areas', label: 'Areas', icon: '◫' },
  { view: 'settings', label: 'Settings', icon: '⚙' },
]

const SYNC_DOT = {
  local: 'bg-zinc-400',
  idle: 'bg-emerald-500',
  syncing: 'bg-amber-400',
  offline: 'bg-zinc-400',
  error: 'bg-red-500',
}

/**
 * `session` is undefined while the stored session is being read and null when
 * signed out. `settingPassword` is true after arriving from a reset or invite email.
 */
function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  const [settingPassword, setSettingPassword] = useState(arrivedToSetPassword)
  useEffect(() => {
    if (!supabase) {
      seedIfEmpty()
      return
    }
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setSettingPassword(true)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (userId) void startSync(userId)
    else if (session === null) stopSync()
  }, [userId, session])
  return { session, settingPassword, setSettingPassword }
}

function AreaFilter() {
  const areas = useAreas()
  const filter = useStore((s) => s.settings.areaFilter)
  const setSettings = useStore((s) => s.setSettings)
  const chip = (id: string | null, name: string, color?: string) => (
    <button
      key={id ?? 'all'}
      aria-pressed={filter === id}
      className={`btn shrink-0 rounded-full px-3 py-1 text-xs ${filter === id ? 'btn-primary' : ''}`}
      onClick={() => setSettings({ areaFilter: id })}
    >
      {color && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}
      {name}
    </button>
  )
  return (
    <div className="flex gap-1.5 overflow-x-auto" aria-label="Area filter">
      {chip(null, 'All')}
      {areas.map((a) => chip(a.id, a.name, a.color))}
    </div>
  )
}

function Shell({ email }: { email: string | null }) {
  const { view, setView, editingTaskId, editTask, planning, setPlanning, reviewing, setReviewing } = useUi()
  useReminders()
  const status = useStore((s) => s.syncStatus)
  const allTasks = useTasks({ ignoreFilter: true })
  const inboxCount = useMemo(() => allTasks.filter((t) => !t.done && !t.area_id).length, [allTasks])

  const navButton = (n: (typeof NAV)[number], mobile: boolean) => (
    <button
      key={n.view}
      aria-current={view === n.view ? 'page' : undefined}
      onClick={() => setView(n.view)}
      className={
        mobile
          ? `flex flex-1 cursor-pointer flex-col items-center gap-0.5 py-2 text-[10px] ${view === n.view ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-500'}`
          : `flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ${view === n.view ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'}`
      }
    >
      <span aria-hidden className={mobile ? 'text-lg leading-none' : 'w-5 text-center'}>
        {n.icon}
      </span>
      <span>{n.label}</span>
      {n.view === 'inbox' && inboxCount > 0 && (
        <span className={`chip ${mobile ? 'absolute -mt-1 ml-8' : 'ml-auto'}`} data-testid="inbox-count">
          {inboxCount}
        </span>
      )}
    </button>
  )

  return (
    <div className="flex h-full">
      <aside className="hidden w-52 shrink-0 flex-col border-r border-zinc-200 p-3 md:flex dark:border-zinc-800">
        <div className="mb-4 flex items-center gap-2 px-3 pt-2">
          <span className="text-lg font-semibold">Tempo</span>
          <span className={`ml-auto h-2 w-2 rounded-full ${SYNC_DOT[status]}`} title={`Sync: ${status}`} />
        </div>
        <nav className="space-y-0.5">{NAV.map((n) => navButton(n, false))}</nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="space-y-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <QuickCapture />
          {view !== 'settings' && view !== 'inbox' && view !== 'habits' && <AreaFilter />}
        </header>

        <main className={`min-h-0 flex-1 p-4 ${view === 'today' ? '' : 'overflow-y-auto'}`}>
          {view === 'today' && <TodayView />}
          {view === 'inbox' && <InboxView />}
          {view === 'upcoming' && <UpcomingView />}
          {view === 'habits' && <HabitsView />}
          {view === 'areas' && <AreasView />}
          {view === 'settings' && <SettingsView email={email} />}
        </main>

        <FocusBar />

        <nav
          className="flex border-t border-zinc-200 bg-white md:hidden dark:border-zinc-800 dark:bg-zinc-900"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {NAV.map((n) => navButton(n, true))}
        </nav>
      </div>

      {editingTaskId && <TaskEditor id={editingTaskId} onClose={() => editTask(null)} />}
      {planning && <PlanDay onClose={() => setPlanning(false)} />}
      {reviewing && <ReviewDay onClose={() => setReviewing(false)} />}
    </div>
  )
}

export default function App() {
  const { session, settingPassword, setSettingPassword } = useSession()
  if (session === undefined) return null
  if (supabase && !session) return <SignIn />
  if (session && settingPassword) {
    return <SetPassword email={session.user.email ?? null} onDone={() => setSettingPassword(false)} />
  }
  return <Shell email={session?.user.email ?? null} />
}
