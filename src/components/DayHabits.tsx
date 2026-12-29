import { useMemo } from 'react'
import { formatTime } from '../lib/dates'
import { checkedDates, countOn, doneOn, streak, weekCount } from '../lib/habits'
import { live, setCount, toggleCheck, useStore } from '../lib/store'
import type { Habit } from '../lib/types'
import { HABIT_DRAG_TYPE, scheduleHabit, useToday } from '../lib/ui'
import { Icon } from './Icon'

function HabitRow({ habit, date, showStreak }: { habit: Habit; date: string; showStreak: boolean }) {
  const checks = useStore((s) => s.data.checks)
  const blocks = useStore((s) => s.data.blocks)
  const today = useToday()
  const dates = useMemo(() => checkedDates(live(checks), habit.id, habit.target_count), [checks, habit.id, habit.target_count])
  const count = useMemo(() => countOn(live(checks), habit.id, date), [checks, habit.id, date])
  const slot = useMemo(
    () => live(blocks).find((b) => b.habit_id === habit.id && b.date === date),
    [blocks, habit.id, date],
  )
  const done = dates.has(date)
  const s = streak(habit, dates, today)
  return (
    <div
      className="flex items-center gap-3 border-b border-zinc-100 px-3 py-2 last:border-b-0 dark:border-zinc-800"
      data-testid="habit-row"
      // Drag onto the schedule to give the habit a time today.
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(HABIT_DRAG_TYPE, habit.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
    >
      <button
        role="checkbox"
        aria-checked={done}
        aria-label={habit.name}
        onClick={() => toggleCheck(habit.id, date)}
        className={`flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border-2 text-[11px] leading-none ${
          done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-zinc-300 hover:border-emerald-500 dark:border-zinc-600'
        }`}
      >
        {done && <Icon name="check" size={12} />}
      </button>
      <span className={`min-w-0 flex-1 truncate text-sm ${done ? 'text-zinc-400 line-through' : ''}`}>{habit.name}</span>
      {habit.target_count && (
        <label className="flex shrink-0 items-center gap-1 text-xs text-zinc-500 tabular-nums">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            className="input w-14 px-1.5 py-0.5 text-center text-sm"
            value={count || ''}
            placeholder="0"
            aria-label={`${habit.name} count`}
            onChange={(e) => setCount(habit.id, date, Number(e.target.value) || 0)}
          />
          / {habit.target_count}
        </label>
      )}
      {showStreak && habit.target_per_week < 7 && (
        <span className="chip">
          {weekCount(dates, today)}/{habit.target_per_week} this week
        </span>
      )}
      {showStreak && s.count > 0 && (
        <span className="chip" title="Current streak">
          <Icon name="flame" size={12} className="text-orange-500" />
          {s.count}
          {s.unit}
        </span>
      )}
      {slot ? (
        <button
          className="chip cursor-pointer bg-indigo-50 text-indigo-700 tabular-nums dark:bg-indigo-950 dark:text-indigo-300"
          onClick={() => scheduleHabit(habit.id, date)}
          aria-label={`Change the time of ${habit.name}`}
          title="On the timeline"
        >
          <Icon name="clock" size={11} />
          {formatTime(slot.start_min)}–{formatTime(slot.start_min + slot.duration_min)}
        </button>
      ) : (
        <button
          className="-my-1 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-indigo-600 dark:hover:bg-zinc-800"
          onClick={() => scheduleHabit(habit.id, date)}
          aria-label={`Give ${habit.name} a time`}
          title="Give it a time"
        >
          <Icon name="clock" />
        </button>
      )}
    </div>
  )
}

/** A day's routines and habits, shown above the task list. Renders nothing until some exist. */
export function DayHabits({ date }: { date: string }) {
  const routinesTable = useStore((s) => s.data.routines)
  const habitsTable = useStore((s) => s.data.habits)
  const checks = useStore((s) => s.data.checks)

  const habits = useMemo(
    () =>
      live(habitsTable)
        .filter((h) => !h.archived)
        .sort((a, b) => a.sort - b.sort),
    [habitsTable],
  )
  const routines = useMemo(
    () =>
      live(routinesTable)
        .filter((r) => !r.archived)
        .sort((a, b) => a.sort - b.sort),
    [routinesTable],
  )
  const ticked = useMemo(() => doneOn(live(checks), habits, date), [checks, habits, date])
  const standalone = habits.filter((h) => !h.routine_id || !routines.some((r) => r.id === h.routine_id))
  if (!habits.length) return null

  return (
    <div className="mb-5 space-y-3" data-testid="day-habits">
      {routines.map((r) => {
        const items = habits.filter((h) => h.routine_id === r.id)
        if (!items.length) return null
        const done = items.filter((h) => ticked.has(h.id)).length
        return (
          <details key={r.id} open={done < items.length}>
            <summary className="section-title !mt-0 cursor-pointer">
              {r.name} · {done}/{items.length}
            </summary>
            <div className="card">
              {items.map((h) => (
                <HabitRow key={h.id} habit={h} date={date} showStreak={false} />
              ))}
            </div>
          </details>
        )
      })}
      {standalone.length > 0 && (
        <div>
          <div className="section-title !mt-0">
            Habits · {standalone.filter((h) => ticked.has(h.id)).length}/{standalone.length}
          </div>
          <div className="card">
            {standalone.map((h) => (
              <HabitRow key={h.id} habit={h} date={date} showStreak />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
