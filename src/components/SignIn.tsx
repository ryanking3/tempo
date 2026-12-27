import { useState } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Email and password sign-in. Accounts are created in the Supabase dashboard,
 * so there is no sign-up or emailed link here: that needs no mail server and
 * works inside the installed Home Screen app.
 */
export function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const signIn = async () => {
    setBusy(true)
    setError(null)
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setError(error.message)
  }

  return (
    <div className="flex h-full items-center justify-center p-6">
      <form
        className="card w-full max-w-sm space-y-4 p-6"
        onSubmit={(e) => {
          e.preventDefault()
          void signIn()
        }}
      >
        <div>
          <h1 className="text-xl font-semibold">Tempo</h1>
          <p className="text-sm text-zinc-500">Sign in to sync across your devices.</p>
        </div>
        <input
          className="input"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          aria-label="Email"
          autoComplete="username"
          autoFocus
          required
        />
        <input
          className="input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          aria-label="Password"
          autoComplete="current-password"
          required
        />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button className="btn btn-primary w-full py-2" disabled={busy}>
          {busy ? 'Please wait…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
