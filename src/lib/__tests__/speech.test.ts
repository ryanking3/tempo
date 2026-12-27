import { describe, expect, it } from 'vitest'
import { parseCapture } from '../parse'
import { normalizeSpeech } from '../speech'

describe('normalizeSpeech', () => {
  it.each([
    ['Call dentist tomorrow at 3 PM.', 'Call dentist tomorrow at 3pm'],
    ['Standup at 9:30 a.m.', 'Standup at 9:30am'],
    ['Gym at 6 p.m. for an hour', 'Gym at 6pm for an hour'],
    ['Ship feature hashtag work', 'Ship feature #work'],
    ['Pay rent priority one', 'Pay rent p1'],
    ['Pay rent priority 2', 'Pay rent p2'],
    ['  Buy   milk!  ', 'Buy milk'],
    ['Email the 3 PMs about launch', 'Email the 3 PMs about launch'],
  ])('%s -> %s', (spoken, expected) => {
    expect(normalizeSpeech(spoken)).toBe(expected)
  })

  it('produces text the capture parser understands', () => {
    const text = normalizeSpeech('Call dentist tomorrow at 3 PM for 30 minutes priority one.')
    expect(parseCapture(text, [], '2026-12-27')).toMatchObject({
      title: 'Call dentist',
      scheduled_date: '2026-12-28',
      start_min: 900,
      estimate_min: 30,
      priority: 3,
    })
  })
})
