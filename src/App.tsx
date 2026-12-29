import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState } from 'react'
import { BlockEditor } from './components/BlockEditor'
import { FocusBar } from './components/FocusBar'
import { Icon, type IconName } from './components/Icon'
import { PlanDay } from './components/PlanDay'
import { CaptureHints, QuickCapture } from './components/QuickCapture'
import { ReviewDay } from './components/ReviewDay'
import { Search } from './components/Search'
import { SetPassword } from './components/SetPassword'
import { SignIn } from './components/SignIn'
import { TaskEditor } from './components/TaskEditor'
import { TimerHost } from './components/TimerDone'
import { TimerSheet } from './components/TimerSheet'
import { WeekReview } from './components/WeekReview'
import { Toast } from './components/Toast'
import { seedIfEmpty, useStore } from './lib/store'
import { arrivedToSetPassword, supabase } from './lib/supabase'
import { startSync, stopSync } from './lib/sync'
import { useAreas, useTasks, useUi, type View } from './lib/ui'
import { useReminders } from './lib/useReminders'
import { AreasView } from './views/AreasView'
import { ExamsView } from './views/ExamsView'
import { HabitsView } from './views/HabitsView'
import { InboxView } from './views/InboxView'
import { NotesView } from './views/NotesView'
import { SettingsView } from './views/SettingsView'
import { TodayView } from './views/TodayView'
import { UpcomingView } from './views/UpcomingView'

type NavItem = { view: View; label: string; icon: IconName }
const EXAMS: NavItem = { view: 'exams', label: 'Exams', icon: 'cap' }
const BASE_NAV: NavItem[] = [
  { view: 'today', label: 'Today', icon: 'sun' },
  { view: 'inbox', label: 'Inbox', icon: 'inbox' },
  { view: 'upcoming', label: 'Upcoming', icon: 'calendar' },
  { view: 'notes', label: 'Notes', icon: 'note' },
  { view: 'habits', label: 'Habits', icon: 'habits' },
  { view: 'areas', label: 'Areas', icon: 'layers' },
]
const SETTINGS = { view: 'settings', label: 'Settings', icon: 'settings' } as const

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
      className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        filter === id
          ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
          : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
      }`}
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
  const { view, setView, editingTaskId, editTask, planning, setPlanning, reviewing, setReviewing, mode, draft, scheduling, setScheduling, creating, setCreating, searching, setSearching, timing, setTiming } =
    useUi()

  // Cmd/Ctrl+K opens search from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearching(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setSearching])
  useReminders()
  const status = useStore((s) => s.syncStatus)
  const studyMode = useStore((s) => s.settings.studyMode)
  /** Exams sit after Upcoming, and only in study mode. */
  const NAV = useMemo(() => (studyMode ? [...BASE_NAV.slice(0, 3), EXAMS, ...BASE_NAV.slice(3)] : BASE_NAV), [studyMode])
  // A readable column: wide for the two-pane day, narrower for single lists.
  const width = view === 'today' ? 'max-w-6xl' : view === 'notes' ? 'max-w-5xl' : 'max-w-3xl'
  /** Screens that fill the height and scroll inside their own panes. */
  const fills = view === 'today' || view === 'notes'
  const allTasks = useTasks({ ignoreFilter: true })
  const inboxCount = useMemo(() => allTasks.filter((t) => !t.done && !t.area_id).length, [allTasks])

  const badge = (n: NavItem | typeof SETTINGS, className: string) =>
    n.view === 'inbox' && inboxCount > 0 ? (
      <span
        className={`rounded-full bg-indigo-600 px-1.5 text-[10px] leading-4 font-semibold text-white ${className}`}
        data-testid="inbox-count"
      >
        {inboxCount}
      </span>
    ) : null

  const sideButton = (n: NavItem | typeof SETTINGS) => (
    <button
      key={n.view}
      aria-current={view === n.view ? 'page' : undefined}
      onClick={() => setView(n.view)}
      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${
        view === n.view
          ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
          : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
      }`}
    >
      <Icon name={n.icon} />
      <span>{n.label}</span>
      {badge(n, 'ml-auto')}
    </button>
  )

  const tabButton = (n: NavItem) => (
    <button
      key={n.view}
      aria-current={view === n.view ? 'page' : undefined}
      onClick={() => setView(n.view)}
      className={`relative flex flex-1 cursor-pointer flex-col items-center gap-0.5 pt-2 pb-1.5 text-[10px] font-medium ${
        view === n.view ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-500'
      }`}
    >
      <Icon name={n.icon} size={22} />
      <span>{n.label}</span>
      {badge(n, 'absolute top-1 left-1/2 ml-1.5')}
    </button>
  )

  return (
    <div className="flex h-full">
      <aside className="hidden w-52 shrink-0 flex-col border-r border-zinc-200 p-3 md:flex dark:border-zinc-800">
        <div className="mb-4 flex items-center gap-2 px-3 pt-2">
          <span className="text-lg font-semibold tracking-tight">Tempo</span>
          <span className={`ml-auto h-2 w-2 rounded-full ${SYNC_DOT[status]}`} title={`Sync: ${status}`} />
        </div>
        <nav className="flex flex-1 flex-col gap-0.5">
          {NAV.map(sideButton)}
          <span className="flex-1" />
          {sideButton(SETTINGS)}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="space-y-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className={`mx-auto flex items-start gap-2 ${width}`}>
            <QuickCapture />
            <button className="btn h-[42px] w-[42px] shrink-0 px-0" onClick={() => setTiming({})} aria-label="Timer" title="Timer">
              <Icon name="timer" />
            </button>
            <button
              className="btn h-[42px] w-[42px] shrink-0 px-0"
              onClick={() => setSearching(true)}
              aria-label="Search"
              title="Search (Ctrl/⌘ K)"
            >
              <Icon name="search" />
            </button>
            <button
              className={`btn h-[42px] w-[42px] shrink-0 px-0 md:hidden ${view === 'settings' ? 'btn-primary' : ''}`}
              onClick={() => setView('settings')}
              aria-label="Settings"
              aria-current={view === 'settings' ? 'page' : undefined}
            >
              <Icon name="settings" />
            </button>
          </div>
          {/* While a task is being typed the filter row gives way to capture hints,
              so neither appearing shifts the page under the pointer. */}
          <div className={`mx-auto ${width}`}>
            {draft.trim() ? (
              <CaptureHints />
            ) : (
              view !== 'settings' && view !== 'inbox' && view !== 'habits' && view !== 'notes' && view !== 'exams' && <AreaFilter />
            )}
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1 flex-col">
        {/* Keyed by view so each screen opens at its top, not at the last one's scroll position. */}
        <main key={view} className={`min-h-0 flex-1 p-4 ${fills ? '' : 'overflow-y-auto'}`}>
          <div className={`mx-auto ${width} ${fills ? 'h-full' : ''}`}>
          {view === 'today' && <TodayView />}
          {view === 'inbox' && <InboxView />}
          {view === 'upcoming' && <UpcomingView />}
          {view === 'exams' && <ExamsView />}
          {view === 'notes' && <NotesView />}
          {view === 'habits' && <HabitsView />}
          {view === 'areas' && <AreasView />}
          {view === 'settings' && <SettingsView email={email} />}
          </div>
        </main>
        <Toast />
        </div>

        <FocusBar />

        <nav
          className="flex border-t border-zinc-200 bg-white md:hidden dark:border-zinc-800 dark:bg-zinc-900"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {NAV.map(tabButton)}
        </nav>
      </div>

      {editingTaskId && <TaskEditor id={editingTaskId} onClose={() => editTask(null)} />}
      {searching && <Search onClose={() => setSearching(false)} />}
      {creating && <TaskEditor initial={creating} onClose={() => setCreating(null)} />}
      {planning && <PlanDay onClose={() => setPlanning(false)} />}
      {reviewing &&
        (mode === 'week' && view === 'today' ? (
          <WeekReview onClose={() => setReviewing(false)} />
        ) : (
          <ReviewDay onClose={() => setReviewing(false)} />
        ))}
      {/* Last, so it sits above Plan day when opened from there. */}
      {scheduling && <BlockEditor draft={scheduling} onClose={() => setScheduling(null)} />}
      {timing && <TimerSheet taskId={timing.taskId} onClose={() => setTiming(null)} />}
      <TimerHost />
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
