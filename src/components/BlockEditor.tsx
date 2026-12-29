import { useMemo, useState } from 'react'
import { formatDay, formatDuration, formatTime } from '../lib/dates'
import { clampStart } from '../lib/layout'
import { doneOn } from '../lib/habits'
import { addBlock, live, toggleCheck, toggleTask, useStore } from '../lib/store'
import { useToday, useUi, type BlockDraft } from '../lib/ui'
import { Modal } from './Modal'

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240]

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/**
 * Sets when something happens: start and length for an existing block, a new
 * free-form block, or a task being put on the timeline.
 */
export function BlockEditor({ draft, onClose }: { draft: BlockDraft; onClose: () => void }) {
  const existing = useStore((s) => ('id' in draft ? s.data.blocks[draft.id] : undefined))
  const tasks = useStore((s) => s.data.tasks)
  const blocks = useStore((s) => s.data.blocks)
  const habits = useStore((s) => s.data.habits)
  const checks = useStore((s) => s.data.checks)
  const patch = useStore((s) => s.patch)
  const remove = useStore((s) => s.remove)
  const editTask = useUi((s) => s.editTask)
  const today = useToday()

  const initial = existing ?? (draft as Exclude<BlockDraft, { id: string }>)
  const [label, setLabel] = useState(existing?.label ?? '')
  const [start, setStart] = useState(formatTime(initial.start_min))
  const [duration, setDuration] = useState(initial.duration_min)
  const [taskId, setTaskId] = useState(initial.task_id ?? '')
  const task = taskId ? tasks[taskId] : undefined
  const habit = initial.habit_id ? habits[initial.habit_id] : undefined
  const habitDone = habit ? doneOn(live(checks), [habit], initial.date).has(habit.id) : false

  /** Tasks for this day that have no time yet, offered when adding a block. */
  const candidates = useMemo(() => {
    const timed = new Set(live(blocks).filter((b) => b.date === initial.date).map((b) => b.task_id))
    return live(tasks).filter(
      (t) =>
        !t.done &&
        !t.parent_id &&
        (t.id === initial.task_id ||
          ((t.scheduled_date === initial.date || t.due_date === initial.date) && !timed.has(t.id))),
    )
  }, [tasks, blocks, initial.date, initial.task_id])

  const startMin = clampStart(toMinutes(start), duration)

  const save = () => {
    if (existing) {
      patch('blocks', existing.id, { label: label.trim(), start_min: startMin, duration_min: duration })
    } else {
      if (task) {
        // Putting a task on a day's timeline plans it for that day; its length becomes its estimate if it had none.
        const changes = {
          ...(task.scheduled_date !== initial.date ? { scheduled_date: initial.date } : {}),
          ...(task.estimate_min ? {} : { estimate_min: duration }),
        }
        if (Object.keys(changes).length) patch('tasks', task.id, changes)
      }
      addBlock({
        date: initial.date,
        start_min: startMin,
        duration_min: duration,
        task_id: habit ? null : (task?.id ?? null),
        habit_id: habit?.id ?? null,
        label: task || habit ? '' : label.trim(),
      })
    }
    onClose()
  }

  return (
    <Modal
      title={existing ? 'Time block' : `Schedule for ${formatDay(initial.date, today).toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          {existing && (
            <button
              className="btn btn-danger"
              onClick={() => {
                remove('blocks', existing.id)
                onClose()
              }}
            >
              Remove
            </button>
          )}
          <span className="flex-1" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save}>
            Save
          </button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        {habit ? (
          <div className="flex items-center gap-2">
            <span className={`flex-1 text-sm font-medium ${habitDone ? 'line-through' : ''}`}>{habit.name}</span>
            {existing && (
              <button type="button" className="btn" onClick={() => toggleCheck(habit.id, initial.date)}>
                {habitDone ? 'Untick' : 'Tick'}
              </button>
            )}
          </div>
        ) : existing && task ? (
          <div className="flex items-center gap-2">
            <span className={`flex-1 text-sm font-medium ${task.done ? 'line-through' : ''}`}>{task.title}</span>
            <button type="button" className="btn" onClick={() => toggleTask(task.id)}>
              {task.done ? 'Reopen' : 'Complete'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                onClose()
                editTask(task.id)
              }}
            >
              Open task
            </button>
          </div>
        ) : (
          <>
            {!existing && candidates.length > 0 && (
              <div>
                <label className="label" htmlFor="block-task">
                  Task
                </label>
                <select id="block-task" className="input" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                  <option value="">None, just a label</option>
                  {candidates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {!task && (
              <div>
                <label className="label" htmlFor="block-label">
                  Label
                </label>
                <input
                  id="block-label"
                  className="input"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Lunch, gym, meeting…"
                  autoFocus
                />
              </div>
            )}
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="block-start">
              Start
            </label>
            <input
              id="block-start"
              type="time"
              step={900}
              className="input"
              value={start}
              onChange={(e) => e.target.value && setStart(e.target.value)}
              autoFocus={Boolean(task) && !existing}
            />
          </div>
          <div>
            <label className="label" htmlFor="block-duration">
              Length
            </label>
            <select
              id="block-duration"
              className="input"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
            >
              {[...new Set([...DURATIONS, duration])]
                .sort((a, b) => a - b)
                .map((d) => (
                  <option key={d} value={d}>
                    {formatDuration(d)}
                  </option>
                ))}
            </select>
          </div>
        </div>
        <p className="text-xs text-zinc-500" data-testid="block-range">
          {formatTime(startMin)} to {formatTime(startMin + duration)}
        </p>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
