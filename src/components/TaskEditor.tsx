import { useMemo, useState } from 'react'
import { addDays, formatDuration, formatTime } from '../lib/dates'
import { useFocus } from '../lib/focus'
import { clampStart } from '../lib/layout'
import { addBlock, addTask, deleteTask, live, moveTaskToDay, toggleTask, useStore } from '../lib/store'
import type { Recurrence, Task } from '../lib/types'
import { jiraHref, parseJiraInput, useAreas, useToday, type NewTask } from '../lib/ui'
import { undoable } from '../lib/undo'
import { AutoTextarea } from './AutoTextarea'
import { Icon } from './Icon'
import { Modal } from './Modal'

const LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240]

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

const blank = (initial: NewTask): Task => ({
  id: '',
  updated_at: '',
  deleted: false,
  title: '',
  notes: '',
  area_id: null,
  project_id: null,
  parent_id: null,
  done: false,
  done_at: null,
  due_date: null,
  scheduled_date: null,
  priority: 0,
  estimate_min: null,
  jira_key: null,
  jira_url: null,
  recurrence: null,
  sort: 0,
  created_at: '',
  spent_min: 0,
  ...initial,
})

interface Slot {
  start_min: number
  duration_min: number
}

/**
 * Every detail of a task in one form, including the time it is blocked for.
 * With `id` it edits that task and saves as you go; with `initial` it is a new
 * task that is only created by "Add task".
 */
export function TaskEditor({ id, initial, onClose }: { id?: string; initial?: NewTask; onClose: () => void }) {
  const stored = useStore((s) => (id ? s.data.tasks[id] : undefined))
  const tasks = useStore((s) => s.data.tasks)
  const blocks = useStore((s) => s.data.blocks)
  const projectsTable = useStore((s) => s.data.projects)
  const jiraBase = useStore((s) => s.settings.jiraBaseUrl)
  const focusMin = useStore((s) => s.settings.focusMin)
  const startFocus = useFocus((s) => s.start)
  const patch = useStore((s) => s.patch)
  const remove = useStore((s) => s.remove)
  const areas = useAreas()
  const today = useToday()
  const [subtask, setSubtask] = useState('')
  const [draft, setDraft] = useState<Task>(() => blank(initial ?? {}))
  const [draftSlot, setDraftSlot] = useState<Slot | null>(initial?.slot ?? null)

  const task = id ? stored : draft
  /** The task's block on the day it is planned for, when it has one. */
  const scheduled = task?.scheduled_date
  const block = useMemo(
    () => (id && scheduled ? live(blocks).find((b) => b.task_id === id && b.date === scheduled) : undefined),
    [blocks, id, scheduled],
  )

  const subtasks = useMemo(
    () =>
      id
        ? live(tasks)
            .filter((t) => t.parent_id === id)
            .sort((a, b) => a.sort - b.sort)
        : [],
    [tasks, id],
  )
  const projects = useMemo(
    () => live(projectsTable).filter((p) => !p.archived && p.area_id === task?.area_id),
    [projectsTable, task?.area_id],
  )

  if (!task || task.deleted) return null

  const set = (changes: Partial<Task>) => (id ? patch('tasks', id, changes) : setDraft((d) => ({ ...d, ...changes })))
  const slot: Slot | null = id ? (block ?? null) : draftSlot
  const length = slot?.duration_min ?? task.estimate_min ?? 30

  /** Changes the day. An existing task takes its time block along; "Someday" drops it. */
  const setWhen = (date: string | null) => {
    if (!id) {
      set({ scheduled_date: date })
      if (!date) setDraftSlot(null)
    } else if (date) {
      moveTaskToDay(id, date)
    } else {
      if (block) remove('blocks', block.id)
      set({ scheduled_date: null })
    }
  }

  /** Sets, moves or clears the time. Giving a time to an undated task plans it for today. */
  const setSlot = (next: Slot | null) => {
    const date = task.scheduled_date ?? today
    if (!id) {
      setDraftSlot(next)
      if (next && !task.scheduled_date) set({ scheduled_date: date })
    } else if (!next) {
      if (block) remove('blocks', block.id)
    } else if (block) {
      patch('blocks', block.id, next)
    } else {
      if (!task.scheduled_date) set({ scheduled_date: date })
      addBlock({ date, ...next, task_id: id, label: '' })
    }
    // A task with no estimate takes its block's length.
    if (next && !task.estimate_min) set({ estimate_min: next.duration_min })
  }

  const create = () => {
    const { id: _id, updated_at: _updated, created_at: _created, sort: _sort, ...fields } = draft
    const title = fields.title.trim()
    if (!title) return
    const created = addTask({ ...fields, title })
    if (draftSlot && created.scheduled_date) {
      addBlock({ date: created.scheduled_date, ...draftSlot, task_id: created.id, label: '' })
    }
    onClose()
  }

  const href = jiraHref(task, jiraBase)
  const WHEN: [string, string | null][] = [
    ['Today', today],
    ['Tomorrow', addDays(today, 1)],
    ['Next week', addDays(today, 7)],
    ['Someday', null],
  ]

  return (
    <Modal
      title={id ? 'Task' : 'New task'}
      compact
      onClose={onClose}
      footer={
        id ? (
          <>
            <button
              className="btn btn-danger px-2.5"
              aria-label="Delete"
              title="Delete task"
              onClick={() => {
                undoable(`Deleted “${task.title}”`, () => deleteTask(id))
                onClose()
              }}
            >
              <Icon name="trash" size={16} />
            </button>
            <span className="flex-1" />
            <button
              className="btn"
              title={`Start a ${focusMin}-minute focus session`}
              onClick={() => {
                startFocus(id, focusMin)
                onClose()
              }}
            >
              <Icon name="target" size={15} />
              Focus
            </button>
            <button className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <span className="flex-1" />
            <button className="btn" onClick={onClose}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={create} disabled={!task.title.trim()}>
              Add task
            </button>
          </>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          {id && (
            <button
              role="checkbox"
              aria-checked={task.done}
              aria-label="Completed"
              onClick={() => toggleTask(id)}
              className={`mt-1 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 ${
                task.done ? 'border-indigo-500 bg-indigo-500 text-white' : 'border-zinc-300 text-transparent dark:border-zinc-600'
              }`}
            >
              <Icon name="check" size={12} />
            </button>
          )}
          <AutoTextarea
            className="w-full resize-none overflow-hidden bg-transparent text-lg leading-snug font-semibold outline-none placeholder:text-zinc-400"
            value={task.title}
            onChange={(e) => set({ title: e.target.value.replace(/\n/g, ' ') })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (!id) create()
              }
            }}
            placeholder={id ? 'Task title' : 'What needs doing?'}
            aria-label="Title"
            autoFocus={!id}
          />
        </div>

        <AutoTextarea
          className="input min-h-16 resize-none overflow-hidden"
          value={task.notes}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder="Notes"
          aria-label="Notes"
        />

        <div>
          <div className="label">When</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {WHEN.map(([label, value]) => (
              <button
                key={label}
                aria-pressed={task.scheduled_date === value}
                className={`btn px-2.5 py-1 text-xs ${task.scheduled_date === value ? 'btn-primary' : ''}`}
                onClick={() => setWhen(value)}
              >
                {label}
              </button>
            ))}
            <input
              type="date"
              className="input w-auto flex-1 py-1"
              value={task.scheduled_date ?? ''}
              onChange={(e) => setWhen(e.target.value || null)}
              aria-label="Do on"
            />
          </div>
          <div className="mt-2 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <div>
              <label className="label" htmlFor="t-time">
                Time
              </label>
              <input
                id="t-time"
                type="time"
                step={900}
                className="input py-1.5"
                value={slot ? formatTime(slot.start_min) : ''}
                onChange={(e) =>
                  setSlot(
                    e.target.value ? { start_min: clampStart(toMinutes(e.target.value), length), duration_min: length } : null,
                  )
                }
              />
            </div>
            <div>
              <label className="label" htmlFor="t-length">
                Length
              </label>
              <select
                id="t-length"
                className="input py-1.5"
                value={length}
                disabled={!slot}
                onChange={(e) => slot && setSlot({ start_min: slot.start_min, duration_min: Number(e.target.value) })}
              >
                {[...new Set([...LENGTHS, length])]
                  .sort((a, b) => a - b)
                  .map((d) => (
                    <option key={d} value={d}>
                      {formatDuration(d)}
                    </option>
                  ))}
              </select>
            </div>
            <button
              className="btn btn-ghost h-[34px] px-2 text-zinc-400"
              onClick={() => setSlot(null)}
              disabled={!slot}
              aria-label="Clear time"
              title="No set time"
            >
              <Icon name="x" size={14} />
            </button>
          </div>
          <p className="mt-1 text-xs text-zinc-500" data-testid="task-time">
            {slot
              ? `On the timeline ${formatTime(slot.start_min)} to ${formatTime(slot.start_min + slot.duration_min)}.`
              : 'No set time. Pick one to put it on the timeline.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="t-area">
              Area
            </label>
            <select
              id="t-area"
              className="input"
              value={task.area_id ?? ''}
              onChange={(e) => set({ area_id: e.target.value || null, project_id: null })}
            >
              <option value="">Inbox (none)</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="t-project">
              Project
            </label>
            <select
              id="t-project"
              className="input"
              value={task.project_id ?? ''}
              disabled={!projects.length}
              onChange={(e) => set({ project_id: e.target.value || null })}
            >
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="t-priority">
              Priority
            </label>
            <select
              id="t-priority"
              className="input"
              value={task.priority}
              onChange={(e) => set({ priority: Number(e.target.value) })}
            >
              <option value={0}>None</option>
              <option value={1}>Low</option>
              <option value={2}>Medium</option>
              <option value={3}>High</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="t-estimate">
              Estimate (min)
            </label>
            <input
              id="t-estimate"
              type="number"
              min={5}
              step={5}
              inputMode="numeric"
              className="input"
              value={task.estimate_min ?? ''}
              onChange={(e) => set({ estimate_min: e.target.value ? Math.max(1, Number(e.target.value)) : null })}
            />
          </div>
          <div>
            <label className="label" htmlFor="t-due">
              Due
            </label>
            <input
              id="t-due"
              type="date"
              className="input"
              value={task.due_date ?? ''}
              onChange={(e) => set({ due_date: e.target.value || null })}
            />
          </div>
          <div>
            <label className="label" htmlFor="t-repeat">
              Repeat
            </label>
            <select
              id="t-repeat"
              className="input"
              value={task.recurrence ?? ''}
              onChange={(e) => {
                const recurrence = (e.target.value || null) as Recurrence | null
                // A repeating task needs a date to repeat from.
                const needsDate = recurrence && !task.scheduled_date && !task.due_date
                set({ recurrence, ...(needsDate ? { scheduled_date: today } : {}) })
              }}
            >
              <option value="">Never</option>
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="label" htmlFor="t-jira">
              Jira key or link
              {href && (
                <a className="ml-2 text-indigo-600 underline dark:text-indigo-300" href={href} target="_blank" rel="noreferrer">
                  Open ↗
                </a>
              )}
            </label>
            <input
              id="t-jira"
              className="input"
              defaultValue={task.jira_url ?? task.jira_key ?? ''}
              placeholder="POD-123"
              onBlur={(e) => set(parseJiraInput(e.target.value))}
            />
          </div>
        </div>

        {(task.spent_min ?? 0) > 0 && (
          <p className="text-xs text-zinc-500">{formatDuration(task.spent_min)} of focus logged</p>
        )}

        {id && (
          <div>
            <div className="label">Subtasks</div>
            {subtasks.map((st) => (
              <div key={st.id} className="flex items-center gap-2 py-1">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-indigo-600"
                  checked={st.done}
                  onChange={() => toggleTask(st.id)}
                  aria-label={`Complete ${st.title}`}
                />
                <input
                  className={`input py-1 ${st.done ? 'text-zinc-400 line-through' : ''}`}
                  value={st.title}
                  onChange={(e) => patch('tasks', st.id, { title: e.target.value })}
                  aria-label="Subtask title"
                />
                <button className="btn btn-ghost px-2" onClick={() => deleteTask(st.id)} aria-label="Delete subtask">
                  <Icon name="x" size={14} />
                </button>
              </div>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!subtask.trim()) return
                addTask({ title: subtask.trim(), parent_id: id, area_id: task.area_id })
                setSubtask('')
              }}
            >
              <input
                className="input mt-1 py-1"
                value={subtask}
                onChange={(e) => setSubtask(e.target.value)}
                placeholder="Add subtask…"
                aria-label="Add subtask"
              />
            </form>
          </div>
        )}
      </div>
    </Modal>
  )
}
