import { useState } from 'react'
import { supabase } from '../lib/supabase'

const MIN_LENGTH = 8

/** Shown after opening a password-reset or invitation email: choose the account's password. */
export function SetPassword({ email, onDone }: { email: string | null; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    if (password.length < MIN_LENGTH) return setError(`Use at least ${MIN_LENGTH} characters.`)
    if (password !== confirm) return setError('The two passwords do not match.')
    setBusy(true)
    setError(null)
    const { error } = await supabase!.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(error.message)
    else onDone()
  }

  return (
    <div className="flex h-full items-center justify-center p-6">
      <form
        className="card w-full max-w-sm space-y-4 p-6"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div>
          <h1 className="text-xl font-semibold">Set your password</h1>
          <p className="text-sm text-zinc-500">{email ? `For ${email}.` : 'Choose a password for your account.'}</p>
        </div>
        {/* Lets a password manager save the new password against the right account. */}
        <input type="email" value={email ?? ''} autoComplete="username" readOnly hidden />
        <input
          className="input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="New password"
          aria-label="New password"
          autoComplete="new-password"
          autoFocus
          required
        />
        <input
          className="input"
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Repeat password"
          aria-label="Repeat password"
          autoComplete="new-password"
          required
        />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button className="btn btn-primary w-full py-2" disabled={busy}>
          {busy ? 'Please wait…' : 'Save password'}
        </button>
        <button type="button" className="btn btn-ghost w-full" onClick={onDone}>
          Skip
        </button>
      </form>
    </div>
  )
}
