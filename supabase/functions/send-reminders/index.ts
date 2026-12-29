// Sends push reminders. Runs on Supabase Edge Functions (Deno), called once a
// minute by pg_cron (see README, "Push reminders").
//
// For every subscribed device it works out the local date and minute in that
// device's time zone, then sends:
//   - a reminder for each time block (task, habit or plain) starting `lead_min` minutes from now
//   - the morning "plan" and evening "review" nudges at their set minute
//   - "time's up" for each running timer that ends before the next call, sent
//     at the second it ends (see timers.ts)
//
// It matches on the exact minute, so it relies on being called every minute.
//
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (provided by Supabase),
// VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET.

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { planTimers, WINDOW_MS, type TimerRow } from './timers.ts'

// Lets work carry on after the response is sent (Supabase Edge Functions).
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined

interface Subscription {
  endpoint: string
  user_id: string
  p256dh: string
  auth: string
  tz: string
  lead_min: number
  morning_min: number
  evening_min: number
}

interface Note {
  title: string
  body: string
  tag: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const clock = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`

/** Local calendar date and minutes from midnight in a time zone. */
function localNow(tz: string, now: Date): { date: string; minute: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)!.value
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minute: Number(get('hour')) * 60 + Number(get('minute')),
  }
}

Deno.serve(async (req) => {
  // With no secret set, nothing is allowed in (not even "Bearer undefined").
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('unauthorized', { status: 401 })
  }
  const vapid = ['VAPID_SUBJECT', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].filter((k) => !Deno.env.get(k))
  if (vapid.length) return new Response(`missing secrets: ${vapid.join(', ')}`, { status: 500 })

  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT')!,
    Deno.env.get('VAPID_PUBLIC_KEY')!,
    Deno.env.get('VAPID_PRIVATE_KEY')!,
  )
  // The service role bypasses Row Level Security, so every query filters by user_id.
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: subs, error } = await db.from('push_subscriptions').select('*')
  if (error) return new Response(error.message, { status: 500 })

  const now = new Date()
  let sent = 0
  let removed = 0

  /** Sends one notification to one device. False when the device is gone and its subscription was removed. */
  const push = async (sub: Subscription, note: Note): Promise<boolean> => {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(note),
      )
      sent++
    } catch (e) {
      // The push service says this subscription no longer exists.
      const status = (e as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) {
        await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        removed++
        return false
      }
      console.error('push failed', status, (e as Error).message)
    }
    return true
  }

  for (const sub of (subs ?? []) as Subscription[]) {
    let local: { date: string; minute: number }
    try {
      local = localNow(sub.tz, now)
    } catch {
      continue // Unknown time zone.
    }
    const notes: Note[] = []

    const start = local.minute + sub.lead_min
    if (start < 1440) {
      const { data: blocks } = await db
        .from('blocks')
        .select('id, task_id, habit_id, label, start_min')
        .eq('user_id', sub.user_id)
        .eq('date', local.date)
        .eq('start_min', start)
        .eq('deleted', false)
      const taskIds = (blocks ?? []).map((b) => b.task_id).filter(Boolean)
      const { data: tasks } = taskIds.length
        ? await db.from('tasks').select('id, title, done, deleted').eq('user_id', sub.user_id).in('id', taskIds)
        : { data: [] }
      const byId = new Map((tasks ?? []).map((t) => [t.id, t]))
      const habitIds = (blocks ?? []).map((b) => b.habit_id).filter(Boolean)
      const { data: habits } = habitIds.length
        ? await db.from('habits').select('id, name, deleted').eq('user_id', sub.user_id).in('id', habitIds)
        : { data: [] }
      const habitById = new Map((habits ?? []).map((h) => [h.id, h]))
      for (const b of blocks ?? []) {
        const task = b.task_id ? byId.get(b.task_id) : undefined
        if (b.task_id && (!task || task.done || task.deleted)) continue
        const habit = b.habit_id ? habitById.get(b.habit_id) : undefined
        if (b.habit_id && (!habit || habit.deleted)) continue
        notes.push({
          title: task?.title ?? habit?.name ?? (b.label || 'Time block'),
          body: sub.lead_min > 0 ? `Starts at ${clock(b.start_min)} (in ${sub.lead_min} min)` : 'Starting now',
          tag: `${local.date}:block:${b.id}:${b.start_min}`,
        })
      }
    }
    if (local.minute === sub.morning_min) {
      notes.push({ title: 'Plan your day', body: 'Pick what you are doing today and block the time.', tag: `${local.date}:morning` })
    }
    if (local.minute === sub.evening_min) {
      notes.push({ title: 'Review your day', body: 'Close out today and roll over what is left.', tag: `${local.date}:evening` })
    }

    for (const note of notes) {
      if (!(await push(sub, note))) break
    }
  }

  // Timers. Each is sent at the second it ends, which can be most of a minute
  // from now, so that part runs on after the response.
  const { data: timers, error: timerError } = await db
    .from('timers')
    .select('id, user_id, ends_at, title, body')
    .lte('ends_at', new Date(now.getTime() + WINDOW_MS).toISOString())
  if (timerError) console.error('timers', timerError.message)
  const plan = planTimers((timers ?? []) as TimerRow[], now.getTime())
  if (plan.drop.length) {
    await db
      .from('timers')
      .delete()
      .in(
        'id',
        plan.drop.map((t) => t.id),
      )
  }
  const ringing = Promise.all(
    plan.ring.map(async ({ row, waitMs }) => {
      await new Promise((resolve) => setTimeout(resolve, waitMs))
      // Taking the row is the check that the timer was not stopped, paused,
      // extended or already rung by an open page while this waited.
      const { data: taken } = await db.from('timers').delete().eq('id', row.id).eq('ends_at', row.ends_at).select('id')
      if (!taken?.length) return
      const note = { title: row.title, body: row.body, tag: `timer:${row.id}` }
      for (const sub of (subs ?? []) as Subscription[]) {
        if (sub.user_id === row.user_id) await push(sub, note)
      }
    }),
  ).catch((e) => console.error('timers', (e as Error).message))
  if (plan.ring.length && typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(ringing)
  else await ringing

  return Response.json({ sent, removed, timers: plan.ring.length })
})
