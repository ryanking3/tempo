import { describe, expect, it } from 'vitest'
import { parseCapture } from '../parse'
import type { Area } from '../types'

const area = (id: string, name: string): Area => ({
  id,
  name,
  color: '#000',
  sort: 0,
  archived: false,
  deleted: false,
  updated_at: '',
})
const AREAS = [area('w', 'Work'), area('p', 'Personal')]
// 2026-12-27 is a Sunday.
const TODAY = '2026-12-27'
const parse = (text: string) => parseCapture(text, AREAS, TODAY)

describe('parseCapture', () => {
  it('keeps plain text as the title', () => {
    expect(parse('Buy milk')).toMatchObject({ title: 'Buy milk', area_id: null, scheduled_date: null })
  })

  it.each([
    ['Call dentist today', '2026-12-27'],
    ['Call dentist tomorrow', '2026-12-28'],
    ['Call dentist tmr', '2026-12-28'],
    ['Call dentist fri', '2027-01-01'],
    ['Call dentist sunday', '2027-01-03'],
    ['Call dentist next week', '2026-12-28'],
    ['Call dentist in 3 days', '2026-12-30'],
    ['Call dentist in 2 weeks', '2027-01-10'],
    ['Call dentist 2027-02-01', '2027-02-01'],
  ])('%s -> scheduled %s', (text, date) => {
    expect(parse(text)).toMatchObject({ title: 'Call dentist', scheduled_date: date })
  })

  it('reads a due date separately from the scheduled date', () => {
    expect(parse('Tax return due fri tomorrow')).toMatchObject({
      title: 'Tax return',
      due_date: '2027-01-01',
      scheduled_date: '2026-12-28',
    })
  })

  it.each([
    ['#work', 'w'],
    ['#Pers', 'p'],
  ])('matches area %s by prefix', (tag, id) => {
    expect(parse(`Thing ${tag}`)).toMatchObject({ title: 'Thing', area_id: id })
  })

  it('leaves an unknown tag in the title', () => {
    expect(parse('Thing #nope')).toMatchObject({ title: 'Thing #nope', area_id: null })
  })

  it.each([
    ['p1', 3],
    ['p2', 2],
    ['p3', 1],
  ])('%s -> priority %i', (token, priority) => {
    expect(parse(`Thing ${token}`)).toMatchObject({ title: 'Thing', priority })
  })

  it.each([
    ['30m', 30],
    ['1h', 60],
    ['1.5h', 90],
    ['1h30m', 90],
  ])('estimate %s -> %i minutes', (token, estimate_min) => {
    expect(parse(`Thing ${token}`)).toMatchObject({ title: 'Thing', estimate_min })
  })

  it.each([
    ['30 minutes', 30],
    ['45 mins', 45],
    ['2 hours', 120],
    ['1.5 hours', 90],
    ['an hour', 60],
    ['half an hour', 30],
  ])('spoken estimate "%s" -> %i minutes', (token, estimate_min) => {
    expect(parse(`Thing ${token}`)).toMatchObject({ title: 'Thing', estimate_min })
  })

  it('drops the "for" in front of a duration', () => {
    expect(parse('Gym tomorrow at 6pm for 1 hour')).toMatchObject({
      title: 'Gym',
      estimate_min: 60,
      start_min: 1080,
      scheduled_date: '2026-12-28',
    })
    expect(parse('Gym for 45m')).toMatchObject({ title: 'Gym', estimate_min: 45 })
  })

  it('leaves a number that is not a duration alone', () => {
    expect(parse('Buy 2 glasses')).toMatchObject({ title: 'Buy 2 glasses', estimate_min: null })
    expect(parse('Wait a minute')).toMatchObject({ title: 'Wait', estimate_min: 1 })
  })

  it.each([
    ['at 14:30', 870],
    ['at 3pm', 900],
    ['at 9', 540],
    ['at 12am', 0],
  ])('time "%s" -> %i and schedules today', (token, start_min) => {
    expect(parse(`Standup ${token}`)).toMatchObject({ title: 'Standup', start_min, scheduled_date: TODAY })
  })

  it('does not treat a bare number as a time', () => {
    expect(parse('Buy 12 eggs')).toMatchObject({ title: 'Buy 12 eggs', start_min: null })
  })

  it.each([
    ['daily', 'daily'],
    ['every day', 'daily'],
    ['every weekday', 'weekdays'],
    ['weekly', 'weekly'],
    ['every month', 'monthly'],
  ])('recurrence "%s" -> %s, starting today', (token, recurrence) => {
    expect(parse(`Stretch ${token}`)).toMatchObject({ title: 'Stretch', recurrence, scheduled_date: TODAY })
  })

  it('keeps a Jira key in the title and records it', () => {
    expect(parse('Fix login POD-123')).toMatchObject({ title: 'Fix login POD-123', jira_key: 'POD-123', jira_url: null })
  })

  it('pulls a Jira browse URL out of the title', () => {
    const url = 'https://example.atlassian.net/browse/POD-9'
    expect(parse(`Fix login ${url}`)).toMatchObject({ title: 'Fix login', jira_key: 'POD-9', jira_url: url })
  })

  it('combines tokens', () => {
    expect(parse('Call dentist tomorrow at 3pm 30m #personal p1')).toEqual({
      title: 'Call dentist',
      area_id: 'p',
      scheduled_date: '2026-12-28',
      due_date: null,
      priority: 3,
      estimate_min: 30,
      start_min: 900,
      jira_key: null,
      jira_url: null,
      recurrence: null,
    })
  })
})
