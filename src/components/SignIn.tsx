import { useState } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Email sign-in with a one-time code. A code is used instead of only a magic
 * link because a link opens in Safari, not in the installed Home Screen app.
 */
export function SignIn() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (fn: () => Promise<{ error: { message: string } | null }>, then?: () => void) => {
    setBusy(true)
    setError(null)
    const { error } = await fn()
    setBusy(false)
    if (error) setError(error.message)
    else then?.()
  }

  const send = () =>
    run(
      () =>
        supabase!.auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
        }),
      () => setSent(true),
    )

  const verify = () => run(() => supabase!.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' }))

  return (
    <div className="flex h-full items-center justify-center p-6">
      <form
        className="card w-full max-w-sm space-y-4 p-6"
        onSubmit={(e) => {
          e.preventDefault()
          void (sent ? verify() : send())
        }}
      >
        <div>
          <h1 className="text-xl font-semibold">Tempo</h1>
          <p className="text-sm text-zinc-500">
            {sent ? `Enter the code sent to ${email.trim()}, or open the link in the email.` : 'Sign in with your email.'}
          </p>
        </div>
        {sent ? (
          <input
            className="input text-center tracking-widest"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="Code"
            aria-label="Sign-in code"
            autoFocus
            required
          />
        ) : (
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            aria-label="Email"
            autoComplete="email"
            autoFocus
            required
          />
        )}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button className="btn btn-primary w-full py-2" disabled={busy}>
          {busy ? 'Please wait…' : sent ? 'Sign in' : 'Send code'}
        </button>
        {sent && (
          <button type="button" className="btn btn-ghost w-full" onClick={() => setSent(false)}>
            Use a different email
          </button>
        )}
      </form>
    </div>
  )
}
