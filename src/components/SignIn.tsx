import { useState } from 'react'
import { authMessage, MIN_PASSWORD, signUpProblem } from '../lib/account'
import { supabase } from '../lib/supabase'
import { useToast } from '../lib/undo'

type Mode = 'in' | 'up' | 'reset'

const COPY: Record<Mode, { lead: string; action: string }> = {
  in: { lead: 'Sign in to sync across your devices.', action: 'Sign in' },
  up: { lead: 'Make an account to keep your days in sync.', action: 'Create account' },
  reset: { lead: 'We will email you a link to set a new password.', action: 'Send the link' },
}

/**
 * Sign in, make an account, or ask for a password reset link. A new account
 * is signed in at once: the project does not confirm email addresses, so no
 * mail server is needed (docs/SETUP.md, step 1).
 */
export function SignIn() {
  const [mode, setMode] = useState<Mode>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const go = (next: Mode) => {
    setMode(next)
    setError(null)
    setNotice(null)
    setAgain('')
  }

  const submit = async () => {
    const address = email.trim()
    const problem = mode === 'up' ? signUpProblem(address, password, again) : null
    if (problem) return setError(problem)
    setBusy(true)
    setError(null)
    setNotice(null)
    const auth = supabase!.auth
    if (mode === 'in') {
      const { error } = await auth.signInWithPassword({ email: address, password })
      if (error) setError(authMessage(error.message))
    } else if (mode === 'up') {
      const { data, error } = await auth.signUp({ email: address, password })
      if (error) setError(authMessage(error.message))
      // Shown once the app opens, so a mistyped address is seen while it can still be fixed.
      else if (data.session) useToast.getState().show(`Account created. You are signed in as ${address}.`)
      // No session: the project asks for the address to be confirmed first.
      else setNotice(`Nearly there. Open the link we sent to ${address}, then sign in.`)
    } else {
      const { error } = await auth.resetPasswordForEmail(address, { redirectTo: window.location.origin })
      if (error) setError(authMessage(error.message))
      else setNotice(`If ${address} has an account, a link is on its way.`)
    }
    setBusy(false)
  }

  return (
    <div className="flex h-full items-center justify-center p-6">
      <form
        className="card w-full max-w-sm space-y-4 p-6"
        noValidate={mode === 'up'}
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div>
          <h1 className="text-xl font-semibold">Tempo</h1>
          <p className="text-sm text-zinc-500">{COPY[mode].lead}</p>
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
        {mode !== 'reset' && (
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'up' ? `Password (at least ${MIN_PASSWORD} characters)` : 'Password'}
            aria-label="Password"
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
            required
          />
        )}
        {mode === 'up' && (
          <input
            className="input"
            type="password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            placeholder="Password again"
            aria-label="Password again"
            autoComplete="new-password"
            required
          />
        )}
        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-zinc-600 dark:text-zinc-300">
            {notice}
          </p>
        )}
        <button className="btn btn-primary w-full py-2" disabled={busy}>
          {busy ? 'Please wait…' : COPY[mode].action}
        </button>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          {mode === 'in' ? (
            <>
              <button type="button" className="underline" onClick={() => go('up')}>
                Create an account
              </button>
              <button type="button" className="text-zinc-500 underline" onClick={() => go('reset')}>
                Forgot password?
              </button>
            </>
          ) : (
            <button type="button" className="underline" onClick={() => go('in')}>
              Back to sign in
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
