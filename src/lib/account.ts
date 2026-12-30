export const MIN_PASSWORD = 8

/** What stops this sign-up form from being sent, in words for the person; null when it can go. */
export function signUpProblem(email: string, password: string, again: string): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a full email address.'
  if (password.length < MIN_PASSWORD) return `Use a password of at least ${MIN_PASSWORD} characters.`
  if (password !== again) return 'The two passwords are different.'
  return null
}

/** The auth server's error, reworded where its own words would not help. */
export function authMessage(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'New accounts are turned off at the moment.'
  if (m.includes('already registered') || m.includes('already been registered'))
    return 'There is already an account with this email. Sign in instead.'
  if (m.includes('invalid login credentials')) return 'Wrong email or password.'
  if (m.includes('rate limit')) return 'Too many tries. Wait a few minutes and try again.'
  return message
}
