import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { formatShortDate, formatTime, parseISODate } from '../lib/dates'
import { partitionDay } from '../lib/day'
import { assignColumns, clampStart, DAY, snap, SNAP } from '../lib/layout'
import { doneOn } from '../lib/habits'
import { addTask, blockHabit, blockTask, live, moveTaskToDay, toggleCheck, toggleTask, useStore } from '../lib/store'
import type { Block, Task } from '../lib/types'
import { HABIT_DRAG_TYPE, useNowMinutes, useTasks, useToday, useUi, type BlockDraft } from '../lib/ui'
import { completeTask } from '../lib/complete'
import { useFocus } from '../lib/focus'
import { BlockEditor } from './BlockEditor'
import { Icon } from './Icon'
import { InlineAdd } from './InlineAdd'
import { HOLD_MS } from '../lib/touchDrag'
import { TASK_DRAG_TYPE } from './TaskRow'

const HOUR_H = 52
const GUTTER = 44
/** Narrowest a day column gets in the week; past that the days scroll sideways. */
const MIN_COL = 124
const px = (min: number) => (min / 60) * HOUR_H
/** Colour of a habit's block. */
const HABIT_COLOR = '#10b981'
const droppable = (types: readonly string[]) => types.includes(TASK_DRAG_TYPE) || types.includes(HABIT_DRAG_TYPE)

interface Drag {
  id: string
  mode: 'move' | 'resize'
  startY: number
  origStart: number
  origDur: number
  origDate: string
  start: number
  dur: number
  date: string
  moved: boolean
}

/** A task with no time yet, listed above its day in the week. */
function UntimedTask({ task }: { task: Task }) {
  const area = useStore((s) => (task.area_id ? s.data.areas[task.area_id] : undefined))
  const editTask = useUi((s) => s.editTask)
  return (
    <div
      className="flex items-start gap-1.5 rounded-md px-1.5 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(TASK_DRAG_TYPE, task.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      data-testid="untimed-task"
    >
      <button
        role="checkbox"
        aria-checked={false}
        aria-label={`Complete ${task.title}`}
        onClick={() => completeTask(task.id)}
        className="mt-0.5 flex h-3.5 w-3.5 shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-zinc-300 dark:border-zinc-600"
        style={area ? { borderColor: area.color } : undefined}
      />
      <button className="min-w-0 flex-1 cursor-pointer text-left text-xs leading-snug" onClick={() => editTask(task.id)}>
        <span className="line-clamp-2 break-words">{task.title}</span>
      </button>
    </div>
  )
}

/**
 * The hour grid for one day or several side by side (the week). Blocks move
 * and resize in 15-minute steps, and across days in the week. Dragging over
 * empty space draws a block; tasks can be dropped onto a time.
 */
export function Timeline({ dates, active = true }: { dates: string[]; active?: boolean }) {
  const blocksTable = useStore((s) => s.data.blocks)
  const tasks = useStore((s) => s.data.tasks)
  const areas = useStore((s) => s.data.areas)
  const habits = useStore((s) => s.data.habits)
  const checks = useStore((s) => s.data.checks)
  const areaFilter = useStore((s) => s.settings.areaFilter)
  const patch = useStore((s) => s.patch)
  /** The block a running timer is filling. */
  const liveBlock = useFocus((s) => s.session?.blockId ?? null)
  const setDate = useUi((s) => s.setDate)
  const setMode = useUi((s) => s.setMode)
  const dayTasks = useTasks()
  const today = useToday()
  const now = useNowMinutes()
  const scroller = useRef<HTMLDivElement>(null)
  const columns = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [editing, setEditing] = useState<BlockDraft | null>(null)
  const [dropAt, setDropAt] = useState<{ date: string; min: number } | null>(null)
  /** A block being drawn by dragging on empty space: the minute pressed and the minute under the pointer. */
  const [draw, setDraw] = useState<{ date: string; anchor: number; end: number; startY: number; moved: boolean } | null>(null)
  const justDrew = useRef(false)
  const grid = useRef<HTMLDivElement>(null)
  /** A finger resting on empty space: becomes a drawn block if it stays put for the hold time. */
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null)
  const drawing = useRef(false)
  useEffect(() => {
    drawing.current = draw !== null
  }, [draw])

  // Once a block is being drawn by touch, the finger must not scroll the day.
  useEffect(() => {
    const el = grid.current
    if (!el) return
    const block = (e: TouchEvent) => {
      if (drawing.current) e.preventDefault()
    }
    el.addEventListener('touchmove', block, { passive: false })
    return () => el.removeEventListener('touchmove', block)
  }, [])
  const cancelHold = () => {
    if (hold.current) clearTimeout(hold.current.timer)
    hold.current = null
  }

  const n = dates.length
  const week = n > 1
  const key = dates.join()

  const blocks = useMemo(
    () =>
      live(blocksTable).filter(
        // A block whose task or habit was deleted elsewhere is hidden rather than shown blank.
        (b) =>
          dates.includes(b.date) &&
          (!b.task_id || (tasks[b.task_id] && !tasks[b.task_id].deleted)) &&
          (!b.habit_id || (habits[b.habit_id] && !habits[b.habit_id].deleted)),
      ),
    // `key` stands in for `dates`, which is a new array on every render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [blocksTable, tasks, habits, key],
  )
  /** `date:habit` for each habit done on a day shown. */
  const habitsDone = useMemo(() => {
    const all = Object.values(habits)
    const live_ = live(checks)
    return new Set(dates.flatMap((d) => [...doneOn(live_, all, d)].map((id) => `${d}:${id}`)))
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [checks, habits, key])

  const shown = useMemo(
    () =>
      blocks.map((b) =>
        drag && drag.id === b.id ? { ...b, start_min: drag.start, duration_min: drag.dur, date: drag.date } : b,
      ),
    [blocks, drag],
  )
  /** Side-by-side placement of overlapping blocks, worked out per day. */
  const placement = useMemo(() => {
    const out: Record<string, { col: number; cols: number }> = {}
    for (const date of dates) Object.assign(out, assignColumns(shown.filter((b) => b.date === date)))
    return out
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, key])

  /** Per day in the week: open tasks planned that day that have no block yet. */
  const untimed = useMemo(() => {
    if (!week) return {}
    const timed = new Set(blocks.filter((b) => b.task_id).map((b) => `${b.date}:${b.task_id}`))
    return Object.fromEntries(
      dates.map((d) => [
        d,
        partitionDay(dayTasks, d, today)
          .planned.filter((t) => !timed.has(`${d}:${t.id}`))
          .sort((a, b) => a.sort - b.sort),
      ]),
    ) as Record<string, Task[]>
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [week, blocks, dayTasks, today, key])

  useEffect(() => {
    // A hidden timeline (the phone's List tab) cannot scroll, so wait until it is shown.
    if (!active) return
    const target = dates.includes(today) ? now - 90 : 7 * 60
    scroller.current?.scrollTo({ top: Math.max(0, px(target)) })
    // Scroll once per day or week shown, not on every clock tick.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, active])

  /** The day and minute under a point on the grid. */
  const pointAt = (clientX: number, clientY: number): { date: string; min: number } => {
    const rect = columns.current!.getBoundingClientRect()
    const index = Math.max(0, Math.min(n - 1, Math.floor(((clientX - rect.left) / rect.width) * n)))
    return { date: dates[index], min: ((clientY - rect.top) / HOUR_H) * 60 }
  }

  const onPointerDown = (e: PointerEvent, b: Block, mode: Drag['mode']) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({
      id: b.id,
      mode,
      startY: e.clientY,
      origStart: b.start_min,
      origDur: b.duration_min,
      origDate: b.date,
      start: b.start_min,
      dur: b.duration_min,
      date: b.date,
      moved: false,
    })
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!drag) return
    const dy = e.clientY - drag.startY
    const delta = snap((dy / HOUR_H) * 60)
    if (drag.mode === 'move') {
      const date = week ? pointAt(e.clientX, e.clientY).date : drag.date
      const moved = drag.moved || Math.abs(dy) > 4 || date !== drag.origDate
      setDrag({ ...drag, moved, date, start: clampStart(drag.origStart + delta, drag.origDur) })
    } else {
      const dur = Math.max(SNAP, Math.min(DAY - drag.origStart, drag.origDur + delta))
      setDrag({ ...drag, moved: drag.moved || Math.abs(dy) > 4, dur })
    }
  }

  const onPointerUp = () => {
    if (!drag) return
    if (drag.moved) {
      if (drag.start !== drag.origStart || drag.dur !== drag.origDur || drag.date !== drag.origDate) {
        patch('blocks', drag.id, { start_min: drag.start, duration_min: drag.dur, date: drag.date })
        // A task follows its block to another day.
        const taskId = blocksTable[drag.id]?.task_id
        if (drag.date !== drag.origDate && taskId && tasks[taskId]?.scheduled_date === drag.origDate) {
          patch('tasks', taskId, { scheduled_date: drag.date })
        }
      }
    } else if (drag.mode === 'move') {
      setEditing({ id: drag.id })
    }
    setDrag(null)
  }

  const todayIndex = dates.indexOf(today)
  const minWidth = week ? GUTTER + n * MIN_COL : undefined
  const colLeft = (index: number, part = 0) => `${((index + part) / n) * 100}%`

  return (
    <div ref={scroller} className="card h-full overflow-auto" data-testid="timeline">
      {week && (
        <div
          className="sticky top-0 z-40 flex border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
          style={{ minWidth }}
        >
          <div className="shrink-0" style={{ width: GUTTER }} />
          {dates.map((d) => (
            <section
              key={d}
              className="min-w-0 flex-1 border-l border-zinc-100 p-1 dark:border-zinc-800"
              aria-label={formatShortDate(d)}
              data-testid="week-day"
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(TASK_DRAG_TYPE)) return
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
              }}
              onDrop={(e) => {
                const id = e.dataTransfer.getData(TASK_DRAG_TYPE)
                if (!id) return
                e.preventDefault()
                moveTaskToDay(id, d)
              }}
            >
              <button
                className="flex w-full cursor-pointer items-baseline gap-1.5 rounded-md px-1.5 py-0.5 text-left hover:text-indigo-600"
                onClick={() => {
                  setDate(d === today ? null : d)
                  setMode('day')
                }}
                title="Open this day"
              >
                <span
                  className={`text-[11px] font-semibold uppercase ${
                    d === today ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-500'
                  }`}
                >
                  {parseISODate(d).toLocaleDateString(undefined, { weekday: 'short' })}
                </span>
                <span
                  className={`rounded-full px-1.5 text-sm font-semibold tabular-nums ${
                    d === today ? 'bg-indigo-600 text-white' : ''
                  }`}
                >
                  {parseISODate(d).getDate()}
                </span>
              </button>
              <div className="max-h-24 overflow-y-auto">
                {untimed[d]?.map((t) => (
                  <UntimedTask key={t.id} task={t} />
                ))}
              </div>
              <div className="-mx-1.5 -mb-1 text-xs">
                <InlineAdd
                  placeholder="Add…"
                  label={`Add to ${formatShortDate(d)}`}
                  onAdd={(title) => addTask({ title, scheduled_date: d, area_id: areaFilter })}
                />
              </div>
            </section>
          ))}
        </div>
      )}

      <div
        ref={grid}
        className="relative"
        style={{ height: px(DAY), minWidth }}
        onPointerDown={(e) => {
          const onEmpty = Boolean((e.target as HTMLElement).dataset.hour)
          if (!onEmpty || e.button !== 0) return
          const at = pointAt(e.clientX, e.clientY)
          const anchor = snap(at.min)
          const startDraw = (moved: boolean) =>
            setDraw({ date: at.date, anchor, end: moved ? Math.min(DAY, anchor + 30) : anchor, startY: e.clientY, moved })
          if (e.pointerType === 'mouse') {
            e.currentTarget.setPointerCapture(e.pointerId)
            startDraw(false)
            return
          }
          // Touch: a drag scrolls the day, so drawing starts only after a press-and-hold.
          const { clientX: x, clientY: y } = e
          hold.current = {
            x,
            y,
            timer: setTimeout(() => {
              hold.current = null
              navigator.vibrate?.(10)
              // Shows a half-hour block straight away, so the hold visibly did something.
              startDraw(true)
            }, HOLD_MS),
          }
        }}
        onPointerMove={(e) => {
          if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 10) cancelHold()
          if (!draw) return
          const end = Math.max(0, Math.min(DAY, snap(pointAt(e.clientX, e.clientY).min)))
          setDraw({ ...draw, end, moved: draw.moved || Math.abs(e.clientY - draw.startY) > 4 })
        }}
        onPointerUp={() => {
          cancelHold()
          if (!draw) return
          if (draw.moved) {
            const start = Math.min(draw.anchor, draw.end)
            const duration = Math.max(SNAP, Math.abs(draw.end - draw.anchor))
            setEditing({ date: draw.date, start_min: clampStart(start, duration), duration_min: duration })
            // The click that follows this release must not open a second editor.
            justDrew.current = true
          }
          setDraw(null)
        }}
        onPointerCancel={() => {
          cancelHold()
          setDraw(null)
        }}
        onClick={(e) => {
          if (justDrew.current) {
            justDrew.current = false
            return
          }
          // After a press on empty space the grid holds the pointer, so the click arrives on the grid itself.
          if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.hour) return
          const at = pointAt(e.clientX, e.clientY)
          setEditing({ date: at.date, start_min: clampStart(Math.floor(at.min / 30) * 30, 30), duration_min: 30 })
        }}
        onDragOver={(e) => {
          if (!droppable(e.dataTransfer.types)) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          const at = pointAt(e.clientX, e.clientY)
          setDropAt({ date: at.date, min: clampStart(snap(at.min), 30) })
        }}
        onDragLeave={() => setDropAt(null)}
        onDrop={(e) => {
          const id = e.dataTransfer.getData(TASK_DRAG_TYPE)
          const habitId = e.dataTransfer.getData(HABIT_DRAG_TYPE)
          setDropAt(null)
          if (!id && !habitId) return
          e.preventDefault()
          const at = pointAt(e.clientX, e.clientY)
          if (habitId) {
            blockHabit(habitId, at.date, clampStart(snap(at.min), 30))
            return
          }
          // Dropped on another day: the task and any block it had move there first.
          moveTaskToDay(id, at.date)
          blockTask(id, at.date, clampStart(snap(at.min), 30))
        }}
      >
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} data-hour={h} className="absolute right-0 left-0" style={{ top: px(h * 60), height: HOUR_H }}>
            <span
              className="pointer-events-none absolute top-0 right-0 border-t border-zinc-200/80 dark:border-zinc-800"
              style={{ left: GUTTER - 4 }}
            />
            <span className="pointer-events-none absolute -top-2 left-2 text-[10px] text-zinc-400 tabular-nums">
              {h > 0 ? formatTime(h * 60) : ''}
            </span>
          </div>
        ))}

        {/* Everything placed by day sits in this layer, so a block dragged to another day is never re-created. */}
        <div
          ref={columns}
          className="pointer-events-none absolute inset-y-0"
          style={{ left: GUTTER, right: week ? 0 : 12 }}
        >
          {week &&
            dates.map((d, i) => (
              <div
                key={d}
                className="absolute inset-y-0 border-l border-zinc-100 dark:border-zinc-800"
                style={{ left: colLeft(i) }}
              />
            ))}

          {todayIndex >= 0 && (
            <div
              className="absolute top-0 bg-zinc-100/70 dark:bg-zinc-950/50"
              style={{ height: px(now), left: colLeft(todayIndex), width: `${100 / n}%` }}
            />
          )}

          {!week && !shown.length && (
            <p
              className="absolute inset-x-0 px-3 text-center text-xs text-zinc-400"
              style={{ top: px((todayIndex >= 0 ? Math.ceil(now / 60) * 60 : 9 * 60) + 20) }}
            >
              Nothing here yet. Drag across a time to block it, or use the clock on a task.
            </p>
          )}

          {draw?.moved && (
            <div
              className="absolute z-20 rounded-md border border-indigo-400 bg-indigo-500/20 px-2 pt-1 text-[10px] text-indigo-700 tabular-nums dark:text-indigo-200"
              style={{
                top: px(Math.min(draw.anchor, draw.end)),
                height: Math.max(px(Math.abs(draw.end - draw.anchor)), 4),
                left: colLeft(dates.indexOf(draw.date)),
                width: `${100 / n}%`,
              }}
              data-testid="draw-ghost"
            >
              {formatTime(Math.min(draw.anchor, draw.end))}–{formatTime(Math.max(draw.anchor, draw.end))}
            </div>
          )}

          {dropAt && (
            <div
              className="absolute rounded-md border-2 border-dashed border-indigo-400 bg-indigo-500/10"
              style={{ top: px(dropAt.min), height: px(30), left: colLeft(dates.indexOf(dropAt.date)), width: `${100 / n}%` }}
            />
          )}

          {shown.map((b) => {
            const task = b.task_id ? tasks[b.task_id] : undefined
            const habit = b.habit_id ? habits[b.habit_id] : undefined
            const area = task?.area_id ? areas[task.area_id] : undefined
            const color = habit ? HABIT_COLOR : (area?.color ?? '#71717a')
            const done = habit ? habitsDone.has(`${b.date}:${habit.id}`) : Boolean(task?.done)
            const name = task?.title ?? habit?.name
            const { col, cols } = placement[b.id] ?? { col: 0, cols: 1 }
            // Under an hour there is room for one line only: title and time side by side.
            const short = b.duration_min < 60
            return (
              <div
                key={b.id}
                data-testid="block"
                data-live={b.id === liveBlock || undefined}
                className={`${b.id === liveBlock ? 'timer-live ' : ''}pointer-events-auto absolute cursor-grab touch-none overflow-hidden rounded-md border-l-4 px-2 text-xs select-none ${
                  drag?.id === b.id ? 'z-20 shadow-lg' : 'z-10'
                } ${done ? 'opacity-50' : ''}`}
                style={{
                  top: px(b.start_min) + 1,
                  height: Math.max(px(b.duration_min) - 2, 16),
                  left: `calc(${colLeft(dates.indexOf(b.date), col / cols)} + 1px)`,
                  width: `calc(${100 / (n * cols)}% - 3px)`,
                  borderColor: color,
                  background: `color-mix(in srgb, ${color} 18%, transparent)`,
                }}
                onPointerDown={(e) => onPointerDown(e, b, 'move')}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => setDrag(null)}
              >
                <div className={`flex gap-1.5 ${short ? 'h-full items-center' : 'items-start pt-1'}`}>
                  {(task || habit) && b.duration_min >= 30 && (
                    <button
                      role="checkbox"
                      aria-checked={done}
                      aria-label={habit ? habit.name : done ? `Reopen ${name}` : `Complete ${name}`}
                      // A habit keeps the square tick it has in the list.
                      className={`flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center border-[1.5px] ${
                        habit ? 'rounded' : 'rounded-full'
                      } ${done ? 'text-white' : 'text-transparent'}`}
                      style={{ borderColor: color, background: done ? color : undefined }}
                      // Not a drag: keep the press from starting one.
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => {
                        if (habit) toggleCheck(habit.id, b.date)
                        else if (task) (task.done ? toggleTask : completeTask)(task.id)
                      }}
                    >
                      <Icon name="check" size={10} />
                    </button>
                  )}
                  <div className={`min-w-0 flex-1 ${short && !week ? 'flex items-center gap-2' : ''}`}>
                    <div className={`truncate font-medium ${done ? 'line-through' : ''}`}>
                      {name ?? (b.label || 'Block')}
                    </div>
                    {/* In the week a short block has room for its title only; the hour lines give the time. */}
                    {(!week || !short) && (
                      <div className="shrink-0 truncate text-[10px] text-zinc-500 tabular-nums dark:text-zinc-400">
                        {formatTime(b.start_min)}–{formatTime(b.start_min + b.duration_min)}
                      </div>
                    )}
                  </div>
                </div>
                <div
                  className="absolute inset-x-0 bottom-0 flex h-2.5 cursor-ns-resize touch-none items-center justify-center"
                  onPointerDown={(e) => onPointerDown(e, b, 'resize')}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={() => setDrag(null)}
                >
                  {b.duration_min >= 45 && <span className="h-0.5 w-6 rounded-full bg-current opacity-25" />}
                </div>
              </div>
            )
          })}

          {todayIndex >= 0 && (
            <div
              className="absolute z-30 flex items-center"
              style={{ top: px(now) - 4, left: `calc(${colLeft(todayIndex)} - 4px)`, width: `calc(${100 / n}% + 4px)` }}
            >
              <span className="h-2 w-2 rounded-full bg-red-500" />
              <span className="h-px flex-1 bg-red-500" />
            </div>
          )}
        </div>
      </div>

      {editing && <BlockEditor draft={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
