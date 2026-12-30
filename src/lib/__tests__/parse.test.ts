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
  // TODAY is Sunday 27 December 2026.
  it.each([
    ['tonight', '2026-12-27'],
    ['day after tomorrow', '2026-12-29'],
    ['tues', '2026-12-29'],
    ['thurs', '2026-12-31'],
    ['on friday', '2027-01-01'],
    ['this sunday', '2026-12-27'],
    ['next friday', '2027-01-01'],
    ['next monday', '2026-12-28'],
    ['this weekend', '2026-12-27'],
    ['next weekend', '2027-01-02'],
    ['next month', '2027-01-01'],
    ['in a week', '2027-01-03'],
    ['in two days', '2026-12-29'],
    ['in 1 month', '2027-01-27'],
    ['end of week', '2027-01-01'],
    ['end of the month', '2026-12-31'],
    ['eom', '2026-12-31'],
    ['jan 5', '2027-01-05'],
    ['January 5th', '2027-01-05'],
    ['5 jan', '2027-01-05'],
    ['5th of January', '2027-01-05'],
    ['on the 5th of january 2028', '2028-01-05'],
    ['dec 30', '2026-12-30'],
    ['dec 1', '2027-12-01'],
    ['05/01/2027', '2027-01-05'],
    ['on 5/1', '2027-01-05'],
    ['on the 3rd', '2027-01-03'],
    ['tomorrow,', '2026-12-28'],
  ])('date "%s" -> %s', (token, date) => {
    expect(parse(`Call dentist ${token}`)).toMatchObject({ title: 'Call dentist', scheduled_date: date })
  })

  it('takes "next Friday" as the Friday of next week', () => {
    // Monday 28 December: this Friday is 1 January, next Friday 8 January.
    expect(parseCapture('Call fri', AREAS, '2026-12-28').scheduled_date).toBe('2027-01-01')
    expect(parseCapture('Call next fri', AREAS, '2026-12-28').scheduled_date).toBe('2027-01-08')
  })

  it.each([
    ['Pay rent by friday', 'Pay rent', '2027-01-01'],
    ['Pay rent by the 5th', 'Pay rent', '2027-01-05'],
    ['Pay rent due 31 dec', 'Pay rent', '2026-12-31'],
    ['Pay rent due 30th', 'Pay rent', '2026-12-30'],
    ['Stand by me', 'Stand by me', null],
  ])('%s -> due %s', (text, title, due_date) => {
    expect(parse(text)).toMatchObject({ title, due_date })
  })

  it.each([
    ['Buy 24/7 pass', 'Buy 24/7 pass'],
    ['Write 2nd draft', 'Write 2nd draft'],
    ['Feb 30 party', 'Feb 30 party'],
    ['Plan the weekend', 'Plan the weekend'],
    ['Read chapter 5', 'Read chapter 5'],
  ])('leaves "%s" alone', (text, title) => {
    expect(parse(text)).toMatchObject({ title, scheduled_date: null, due_date: null, start_min: null })
  })

  it.each([
    ['3pm', 900],
    ['3:30pm', 930],
    ['3.30pm', 930],
    ['14:30', 870],
    ['noon', 720],
    ['at 3', 900],
    ['at 7', 1140],
    ['at 8', 480],
    ['at 12', 720],
    ['at 03:00', 180],
    ['at midnight', 0],
    ['@ 9am', 540],
  ])('time "%s" -> %i', (token, start_min) => {
    expect(parse(`Standup ${token}`)).toMatchObject({ title: 'Standup', start_min, scheduled_date: TODAY })
  })

  it.each([
    ['2-3pm', 840, 60],
    ['2pm-3:30pm', 840, 90],
    ['11-1pm', 660, 120],
    ['9-5pm', 540, 480],
    ['8-9pm', 1200, 60],
    ['9:30-11', 570, 90],
    ['14:00–15:30', 840, 90],
    ['at 2-3', 840, 60],
    ['from 2 to 3pm', 840, 60],
    ['10am until 1', 600, 180],
    ['2pm to 4pm', 840, 120],
  ])('range "%s" -> starts %i for %i min', (token, start_min, estimate_min) => {
    expect(parse(`Lecture ${token}`)).toMatchObject({ title: 'Lecture', start_min, estimate_min })
  })

  it('keeps a length that was said over the one a range implies', () => {
    expect(parse('Lecture 2-3pm 45m')).toMatchObject({ start_min: 840, estimate_min: 45 })
  })

  it.each([
    ['Tickets 2-3', 'Tickets 2-3'],
    ['Midnight snack', 'Midnight snack'],
    ['Version 3.30', 'Version 3.30'],
    ['Move 2 to 3 boxes', 'Move 2 to 3 boxes'],
  ])('does not read a time into "%s"', (text, title) => {
    expect(parse(text)).toMatchObject({ title, start_min: null })
  })

  it('counts "in 20 minutes" from now when the time is known', () => {
    expect(parseCapture('Call mum in 20 minutes', AREAS, TODAY, 600)).toMatchObject({
      title: 'Call mum',
      start_min: 620,
      scheduled_date: TODAY,
      estimate_min: null,
    })
    expect(parseCapture('Call mum in an hour', AREAS, TODAY, 600).start_min).toBe(660)
    // Past midnight it is left as words.
    expect(parseCapture('Call mum in 2 hours', AREAS, TODAY, 1400)).toMatchObject({ title: 'Call mum in', start_min: null })
  })

  it.each([
    ['90min', 90],
    ['1hr', 60],
    ['2hrs', 120],
    ['1h30', 90],
    ['1h 30m', 90],
    ['two hours', 120],
    ['an hour and a half', 90],
    ['1 hour 30 minutes', 90],
    ['1 hour and 15 minutes', 75],
    ['half hour', 30],
    ['ten mins', 10],
  ])('estimate "%s" -> %i min', (token, estimate_min) => {
    expect(parse(`Read ${token}`)).toMatchObject({ title: 'Read', estimate_min })
  })

  it.each([
    ['!', 1],
    ['!!', 2],
    ['!!!', 3],
    ['high priority', 3],
    ['low priority', 1],
  ])('priority "%s" -> %i', (token, priority) => {
    expect(parse(`Email Sam ${token}`)).toMatchObject({ title: 'Email Sam', priority })
  })

  it.each([
    ['weekdays', 'weekdays', TODAY],
    ['every night', 'daily', TODAY],
    ['every monday', 'weekly', '2026-12-28'],
    ['every sunday', 'weekly', TODAY],
    ['each fri at 6pm', 'weekly', '2027-01-01'],
  ])('repeat "%s" -> %s from %s', (token, recurrence, scheduled_date) => {
    expect(parse(`Gym ${token}`)).toMatchObject({ title: 'Gym', recurrence, scheduled_date })
  })

  it('keeps quoted words as title', () => {
    expect(parse('Watch "Tomorrow Never Dies" tomorrow')).toMatchObject({
      title: 'Watch Tomorrow Never Dies',
      scheduled_date: '2026-12-28',
    })
    expect(parse('Read "daily" news')).toMatchObject({ title: 'Read daily news', recurrence: null })
  })

  it('reads a whole sentence', () => {
    expect(parse('Revise cardio on friday from 2 to 4pm #personal !! by 5 jan')).toMatchObject({
      title: 'Revise cardio',
      scheduled_date: '2027-01-01',
      start_min: 840,
      estimate_min: 120,
      area_id: 'p',
      priority: 2,
      due_date: '2027-01-05',
    })
  })
})
