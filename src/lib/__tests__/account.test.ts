import { describe, expect, it } from 'vitest'
import { authMessage, signUpProblem } from '../account'

describe('signUpProblem', () => {
  it.each([
    ['a@b.co', 'longenough', 'longenough', null],
    ['  a@b.co ', 'longenough', 'longenough', null],
    ['a@b', 'longenough', 'longenough', 'Enter a full email address.'],
    ['not an email', 'longenough', 'longenough', 'Enter a full email address.'],
    ['a@b.co', 'short', 'short', 'Use a password of at least 8 characters.'],
    ['a@b.co', 'longenough', 'longenougj', 'The two passwords are different.'],
  ])('%s / %s / %s -> %s', (email, password, again, expected) => {
    expect(signUpProblem(email, password, again)).toBe(expected)
  })
})

describe('authMessage', () => {
  it.each([
    ['Signups not allowed for this instance', 'New accounts are turned off at the moment.'],
    ['User already registered', 'There is already an account with this email. Sign in instead.'],
    ['Invalid login credentials', 'Wrong email or password.'],
    ['email rate limit exceeded', 'Too many tries. Wait a few minutes and try again.'],
    ['Something else', 'Something else'],
  ])('%s -> %s', (raw, expected) => {
    expect(authMessage(raw)).toBe(expected)
  })
})
