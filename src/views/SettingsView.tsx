import { useMemo, useState } from 'react'
import { Icon } from '../components/Icon'
import { chime, unlockAudio } from '../lib/alarm'
import { formatTime, todayISO } from '../lib/dates'
import { notificationsSupported, requestNotifications } from '../lib/notify'
import { disablePush, enablePush, pushAvailable } from '../lib/push'
import { exportJSON, restoreNote, restoreTask, useStore, type Settings } from '../lib/store'
import { supabase } from '../lib/supabase'
import { stopSync, syncNow } from '../lib/sync'
import { trashed, TRASH_DAYS } from '../lib/trash'
import { useToday } from '../lib/ui'

const STATUS_TEXT = {
  local: 'Local only — data stays on this device',
  idle: 'Synced',
  syncing: 'Syncing…',
  offline: 'Offline — changes will sync when you reconnect',
  error: 'Sync error',
}

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

function Reminders() {
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const [message, setMessage] = useState<string | null>(null)

  const toggle = async () => {
    setMessage(null)
    if (settings.reminders) {
      setSettings({ reminders: false })
      await disablePush()
      return
    }
    if (!(await requestNotifications())) {
      setMessage(
        notificationsSupported()
          ? 'Notifications are blocked for this site. Allow them in the browser or system settings.'
          : 'This browser cannot show notifications. On iPhone, add Tempo to the Home Screen first.',
      )
      return
    }
    setSettings({ reminders: true })
    try {
      await enablePush()
    } catch (e) {
      setMessage(`Push could not be set up (${e instanceof Error ? e.message : 'unknown error'}). Reminders will show while Tempo is open.`)
    }
  }

  // A device with a push subscription keeps its reminder times on the server.
  const update = (changes: Partial<Settings>) => {
    setSettings(changes)
    if (settings.pushActive) void enablePush().catch(() => {})
  }

  return (
    <section className="card space-y-3 p-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-sm font-semibold">Reminders</h2>
        <button className={`btn ${settings.reminders ? '' : 'btn-primary'}`} onClick={() => void toggle()}>
          {settings.reminders ? 'Turn off' : 'Turn on'}
        </button>
      </div>
      <p className="text-xs text-zinc-500" data-testid="reminder-mode">
        {!settings.reminders
          ? 'Off. Get notified before each time block, with a morning planning and evening review nudge.'
          : settings.pushActive
            ? 'On. Sent by push, so they arrive even when Tempo is closed.'
            : pushAvailable()
              ? 'On, while Tempo is open.'
              : 'On, while Tempo is open. Push to a closed app needs an account and a push key (see README).'}
      </p>
      {message && <p className="text-xs text-red-600 dark:text-red-400">{message}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="r-lead">
            Before a block
          </label>
          <select id="r-lead" className="input" value={settings.leadMin} onChange={(e) => update({ leadMin: Number(e.target.value) })}>
            {[0, 5, 10, 15, 30].map((m) => (
              <option key={m} value={m}>
                {m ? `${m} min` : 'At start'}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="r-morning">
            Plan nudge
          </label>
          <input
            id="r-morning"
            type="time"
            className="input"
            value={formatTime(settings.morningMin)}
            onChange={(e) => e.target.value && update({ morningMin: toMinutes(e.target.value) })}
          />
        </div>
        <div>
          <label className="label" htmlFor="r-evening">
            Review nudge
          </label>
          <input
            id="r-evening"
            type="time"
            className="input"
            value={formatTime(settings.eveningMin)}
            onChange={(e) => e.target.value && update({ eveningMin: toMinutes(e.target.value) })}
          />
        </div>
      </div>
    </section>
  )
}

const TRASH_PREVIEW = 6

function Trash() {
  const data = useStore((s) => s.data)
  const today = useToday()
  const items = useMemo(() => trashed(data, today), [data, today])
  const [all, setAll] = useState(false)
  return (
    <section className="card space-y-2 p-4" aria-label="Recently deleted">
      <h2 className="text-sm font-semibold">Recently deleted</h2>
      {items.length ? (
        <>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {(all ? items : items.slice(0, TRASH_PREVIEW)).map((item) => (
              <li key={`${item.kind}:${item.id}`} className="flex items-center gap-2 py-1.5 text-sm" data-testid="trash-item">
                <span className="chip shrink-0">{item.kind === 'task' ? 'Task' : 'Note'}</span>
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
                <span className="hidden shrink-0 text-xs text-zinc-500 sm:inline">
                  {new Date(item.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                </span>
                <button
                  className="btn shrink-0 px-2 py-1 text-xs"
                  aria-label={`Restore ${item.title}`}
                  onClick={() => (item.kind === 'task' ? restoreTask(item.id) : restoreNote(item.id))}
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
          {items.length > TRASH_PREVIEW && (
            <button className="cursor-pointer text-xs text-zinc-500 hover:text-indigo-600" onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show all ${items.length}`}
            </button>
          )}
        </>
      ) : (
        <p className="text-xs text-zinc-500">Nothing deleted in the last {TRASH_DAYS} days.</p>
      )}
      {items.length > 0 && (
        <p className="text-xs text-zinc-500">Deleted tasks and notes can be brought back for {TRASH_DAYS} days.</p>
      )}
    </section>
  )
}

export function SettingsView({ email }: { email: string | null }) {
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const status = useStore((s) => s.syncStatus)
  const error = useStore((s) => s.syncError)
  const pending = useStore((s) => s.dirty.length)
  const reset = useStore((s) => s.reset)

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportJSON()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `tempo-export-${todayISO()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const signOut = async () => {
    if (pending && !confirm(`${pending} change(s) have not synced and will be lost. Sign out anyway?`)) return
    stopSync()
    await supabase?.auth.signOut()
    reset(null)
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold">Settings</h1>

      <section className="card space-y-2 p-4">
        <h2 className="text-sm font-semibold">Sync</h2>
        <p className="text-sm" data-testid="sync-status">
          {STATUS_TEXT[status]}
          {supabase && pending > 0 && ` · ${pending} pending`}
        </p>
        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
        {supabase ? (
          <div className="flex flex-wrap items-center gap-2">
            {email && <span className="text-xs text-zinc-500">Signed in as {email}</span>}
            <span className="flex-1" />
            <button className="btn" onClick={() => void syncNow()}>
              Sync now
            </button>
            <button className="btn" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        ) : (
          <p className="text-xs text-zinc-500">
            This copy runs without an account, so nothing leaves this device. Sync is set up when the app is built
            (see docs/SETUP.md).
          </p>
        )}
      </section>

      <Reminders />

      <section className="card space-y-2 p-4">
        <h2 className="text-sm font-semibold">Timer</h2>
        <label className="label" htmlFor="focus-min">
          Usual length
        </label>
        <select
          id="focus-min"
          className="input max-w-40"
          value={settings.focusMin}
          onChange={(e) => setSettings({ focusMin: Number(e.target.value) })}
        >
          {[...new Set([15, 25, 45, 50, 60, 90, settings.focusMin])].sort((a, b) => a - b).map((m) => (
            <option key={m} value={m}>
              {m} min
            </option>
          ))}
        </select>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            className="btn"
            aria-pressed={settings.alarmSound}
            onClick={() => setSettings({ alarmSound: !settings.alarmSound })}
            aria-label={settings.alarmSound ? 'Turn off the timer sound' : 'Turn on the timer sound'}
          >
            <Icon name="bell" size={15} />
            Sound {settings.alarmSound ? 'on' : 'off'}
          </button>
          <button
            className="btn"
            aria-pressed={settings.timerBlocks}
            onClick={() => setSettings({ timerBlocks: !settings.timerBlocks })}
            aria-label={settings.timerBlocks ? 'Stop showing timers on the calendar' : 'Show timers on the calendar'}
          >
            <Icon name="timer" size={15} />
            On the calendar: {settings.timerBlocks ? 'yes' : 'no'}
          </button>
          <button
            className="btn"
            onClick={() => {
              unlockAudio()
              chime()
            }}
          >
            Play it
          </button>
        </div>
        <p className="text-xs text-zinc-500">
          Start one with the timer button at the top, or from a task with Focus (the time is then logged on the task). It rings
          until you answer while Tempo is open in a tab or window. With Tempo closed, a device with reminders on gets a
          notification instead.
        </p>
      </section>

      <section className="card space-y-2 p-4">
        <h2 className="text-sm font-semibold">Day length</h2>
        <label className="label" htmlFor="capacity">
          Hours of work a day can hold
        </label>
        <select
          id="capacity"
          className="input max-w-40"
          value={settings.capacityMin}
          onChange={(e) => setSettings({ capacityMin: Number(e.target.value) })}
        >
          <option value={0}>No limit</option>
          {[4, 5, 6, 7, 8, 9, 10, 12].map((h) => (
            <option key={h} value={h * 60}>
              {h} hours
            </option>
          ))}
        </select>
        <p className="text-xs text-zinc-500">
          Today warns when the tasks and blocks planned for a day add up to more than this.
        </p>
      </section>

      <section className="card space-y-2 p-4">
        <div className="flex items-center gap-2">
          <h2 className="flex-1 text-sm font-semibold">Study mode</h2>
          <button
            className={`btn ${settings.studyMode ? '' : 'btn-primary'}`}
            aria-label={settings.studyMode ? 'Turn off study mode' : 'Turn on study mode'}
            onClick={() => setSettings({ studyMode: !settings.studyMode })}
          >
            {settings.studyMode ? 'Turn off' : 'Turn on'}
          </button>
        </div>
        <p className="text-xs text-zinc-500">
          {settings.studyMode
            ? 'On. Exams has its own screen, Today counts down to the next one, and finishing a study session offers spaced reviews.'
            : 'Off. Adds exams with a countdown, study sessions planned from your topics and study hours, and spaced reviews.'}{' '}
          Turning it off only hides these: exams and study tasks are kept. Set on each device.
        </p>
      </section>

      <section className="card space-y-2 p-4">
        <h2 className="text-sm font-semibold">Jira</h2>
        <label className="label" htmlFor="jira-base">
          Site URL, used to open ticket keys such as POD-123
        </label>
        <input
          id="jira-base"
          className="input"
          type="url"
          value={settings.jiraBaseUrl}
          onChange={(e) => setSettings({ jiraBaseUrl: e.target.value.trim() })}
          placeholder="https://your-site.atlassian.net"
        />
        <p className="text-xs text-zinc-500">Stored on this device only.</p>
      </section>

      <Trash />

      <section className="card space-y-2 p-4">
        <h2 className="text-sm font-semibold">Data</h2>
        <button className="btn" onClick={download}>
          Export as JSON
        </button>
      </section>

      <section className="card space-y-1 p-4 text-sm text-zinc-600 dark:text-zinc-300">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Install</h2>
        <p>iPhone: open in Safari → Share → Add to Home Screen.</p>
        <p>Mac: Safari → File → Add to Dock, or Chrome → Install.</p>
      </section>
    </div>
  )
}
