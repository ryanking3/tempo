import { exportJSON, useStore } from '../lib/store'
import { supabase } from '../lib/supabase'
import { stopSync, syncNow } from '../lib/sync'
import { todayISO } from '../lib/dates'

const STATUS_TEXT = {
  local: 'Local only — data stays on this device',
  idle: 'Synced',
  syncing: 'Syncing…',
  offline: 'Offline — changes will sync when you reconnect',
  error: 'Sync error',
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
    <div className="max-w-xl space-y-5">
      <h1 className="text-lg font-semibold">Settings</h1>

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
            Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to turn on accounts and sync.
          </p>
        )}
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
