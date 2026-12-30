import { useMemo } from 'react'
import { addDays, formatDuration } from '../lib/dates'
import { checkedDates, streak, weekStart } from '../lib/habits'
import { addHabit, addRoutine, deleteHabit, deleteRoutine, live, toggleCheck, useStore } from '../lib/store'
import type { Habit, Routine } from '../lib/types'
import { Empty } from '../components/Empty'
import { Icon } from '../components/Icon'
import { InlineAdd } from '../components/InlineAdd'
import { useToday } from '../lib/ui'

const WEEKS = 12

/** Twelve weeks of ticks, one column per week, Monday at the top. Click a day to toggle it. */
function Heatmap({ habit, dates }: { habit: Habit; dates: Set<string> }) {
  const today = useToday()
  const first = addDays(weekStart(today), -7 * (WEEKS - 1))
  return (
    <div className="grid grid-flow-col grid-rows-7 gap-0.5" style={{ width: 'max-content' }} aria-label="Last 12 weeks">
      {Array.from({ length: WEEKS * 7 }, (_, i) => {
        const date = addDays(first, i)
        const future = date > today
        return (
          <button
            key={date}
            title={date}
            disabled={future}
            onClick={() => toggleCheck(habit.id, date)}
            className={`h-3 w-3 rounded-[3px] ${
              dates.has(date)
                ? 'bg-emerald-500'
                : future
                  ? 'bg-zinc-100 dark:bg-zinc-900'
                  : 'cursor-pointer bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700'
            } ${date === today ? 'ring-1 ring-zinc-400' : ''}`}
          />
        )
      })}
    </div>
  )
}

function HabitCard({ habit }: { habit: Habit }) {
  const checks = useStore((s) => s.data.checks)
  const patch = useStore((s) => s.patch)
  const today = useToday()
  const dates = useMemo(() => checkedDates(live(checks), habit.id, habit.target_count), [checks, habit.id, habit.target_count])
  const s = streak(habit, dates, today)
  return (
    <div className="card space-y-2 p-2" data-testid="habit-card">
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="input-quiet min-w-40 flex-1 font-medium"
          value={habit.name}
          onChange={(e) => patch('habits', habit.id, { name: e.target.value })}
          aria-label="Habit name"
        />
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <select
            className="input w-auto py-1"
            value={habit.target_per_week}
            onChange={(e) => patch('habits', habit.id, { target_per_week: Number(e.target.value) })}
            aria-label="Target"
          >
            <option value={7}>Every day</option>
            {[6, 5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n}× a week
              </option>
            ))}
          </select>
          <select
            className="input w-auto py-1"
            value={habit.duration_min ?? ''}
            onChange={(e) => patch('habits', habit.id, { duration_min: Number(e.target.value) || null })}
            aria-label={`Length of ${habit.name}`}
            title="How long it takes, for when you give it a time on a day"
          >
            <option value="">No length</option>
            {[15, 30, 45, 60, 90, 120].map((m) => (
              <option key={m} value={m}>
                {formatDuration(m)}
              </option>
            ))}
          </select>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            className="input w-20 py-1"
            value={habit.target_count ?? ''}
            placeholder="Count"
            onChange={(e) => patch('habits', habit.id, { target_count: Math.max(0, Math.round(Number(e.target.value))) || null })}
            aria-label={`Daily number for ${habit.name}`}
            title="A number to reach each day, such as 40 questions. Leave empty for a simple tick."
          />
          <span className="chip py-1" data-testid="streak" title="Current streak">
            <Icon name="flame" size={12} className="text-orange-500" />
            {s.count}
            {s.unit}
          </span>
          <button
            className="btn btn-ghost px-2 text-zinc-400"
            aria-label={`Delete ${habit.name}`}
            onClick={() => {
              if (confirm(`Delete "${habit.name}" and its history?`)) deleteHabit(habit.id)
            }}
          >
            <Icon name="trash" size={14} />
          </button>
        </div>
      </div>
      <div className="overflow-x-auto px-2 pb-1">
        <Heatmap habit={habit} dates={dates} />
      </div>
    </div>
  )
}

function RoutineCard({ routine, items }: { routine: Routine; items: Habit[] }) {
  const patch = useStore((s) => s.patch)
  return (
    <div className="card p-2" data-testid="routine-card">
      <div className="flex items-center gap-2">
        <input
          className="input-quiet flex-1 font-medium"
          value={routine.name}
          onChange={(e) => patch('routines', routine.id, { name: e.target.value })}
          aria-label="Routine name"
        />
        <button
          className="btn btn-ghost px-2 text-zinc-400"
          aria-label={`Delete routine ${routine.name}`}
          onClick={() => {
            if (confirm(`Delete routine "${routine.name}" and its items?`)) deleteRoutine(routine.id)
          }}
        >
          <Icon name="trash" size={14} />
        </button>
      </div>
      <div className="mt-2 space-y-1">
        {items.map((h) => (
          <div key={h.id} className="flex items-center gap-2">
            <input
              className="input-quiet"
              value={h.name}
              onChange={(e) => patch('habits', h.id, { name: e.target.value })}
              aria-label="Routine item"
            />
            <button className="btn btn-ghost px-2 text-zinc-400" onClick={() => deleteHabit(h.id)} aria-label={`Delete ${h.name}`}>
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
        <InlineAdd placeholder={`Add step to ${routine.name}…`} onAdd={(name) => addHabit(name, routine.id)} />
      </div>
    </div>
  )
}

export function HabitsView() {
  const routinesTable = useStore((s) => s.data.routines)
  const habitsTable = useStore((s) => s.data.habits)
  const routines = useMemo(() => live(routinesTable).sort((a, b) => a.sort - b.sort), [routinesTable])
  const habits = useMemo(() => live(habitsTable).sort((a, b) => a.sort - b.sort), [habitsTable])
  const standalone = habits.filter((h) => !h.routine_id || !routines.some((r) => r.id === h.routine_id))

  return (
    <div>
      <h1 className="text-xl font-semibold">Habits & routines</h1>
      <p className="text-xs text-zinc-500">Both show on each day, under your tasks. Tick them off there.</p>

      <div className="section-title">Habits</div>
      <div className="space-y-2">
        {standalone.length === 0 && (
          <Empty icon="habits" title="No habits yet" compact>
            Something to do most days: the gym, reading, 40 practice questions. Give it a name below.
          </Empty>
        )}
        {standalone.map((h) => (
          <HabitCard key={h.id} habit={h} />
        ))}
        <div>
          <InlineAdd placeholder="New habit…" onAdd={(name) => addHabit(name)} />
        </div>
      </div>

      <div className="section-title">Routines</div>
      <p className="mb-2 text-xs text-zinc-500">A routine is a checklist that resets every day, such as Morning or Evening.</p>
      <div className="space-y-2">
        {routines.length === 0 && (
          <Empty icon="repeat" title="No routines yet" compact>
            Name one below, such as Morning, then add its steps.
          </Empty>
        )}
        {routines.map((r) => (
          <RoutineCard key={r.id} routine={r} items={habits.filter((h) => h.routine_id === r.id)} />
        ))}
        <div>
          <InlineAdd placeholder="New routine…" onAdd={(name) => addRoutine(name)} />
        </div>
      </div>
    </div>
  )
}
