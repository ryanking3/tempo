import { useMemo, useState } from 'react'
import { addDays, formatDuration } from '../lib/dates'
import { useFocus } from '../lib/focus'
import { addTask, deleteTask, live, toggleTask, useStore } from '../lib/store'
import type { Recurrence, Task } from '../lib/types'
import { jiraHref, parseJiraInput, scheduleTask, useAreas, useToday } from '../lib/ui'
import { undoable } from '../lib/undo'
import { AutoTextarea } from './AutoTextarea'
import { Icon } from './Icon'
import { Modal } from './Modal'

export function TaskEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const task = useStore((s) => s.data.tasks[id])
  const tasks = useStore((s) => s.data.tasks)
  const projectsTable = useStore((s) => s.data.projects)
  const jiraBase = useStore((s) => s.settings.jiraBaseUrl)
  const focusMin = useStore((s) => s.settings.focusMin)
  const startFocus = useFocus((s) => s.start)
  const patch = useStore((s) => s.patch)
  const areas = useAreas()
  const today = useToday()
  const [subtask, setSubtask] = useState('')

  const subtasks = useMemo(
    () =>
      live(tasks)
        .filter((t) => t.parent_id === id)
        .sort((a, b) => a.sort - b.sort),
    [tasks, id],
  )
  const projects = useMemo(
    () => live(projectsTable).filter((p) => !p.archived && p.area_id === task?.area_id),
    [projectsTable, task?.area_id],
  )

  if (!task || task.deleted) return null
  const set = (changes: Partial<Task>) => patch('tasks', id, changes)
  const href = jiraHref(task, jiraBase)

  const WHEN: [string, string | null][] = [
    ['Today', today],
    ['Tomorrow', addDays(today, 1)],
    ['Next week', addDays(today, 7)],
    ['Someday', null],
  ]

  return (
    <Modal
      title="Task"
      compact
      onClose={onClose}
      footer={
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
          <button
            className="btn"
            onClick={() => {
              onClose()
              scheduleTask(id, task.scheduled_date ?? today)
            }}
          >
            <Icon name="clock" size={15} />
            Block time
          </button>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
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
          <AutoTextarea
            className="w-full resize-none overflow-hidden bg-transparent text-lg leading-snug font-semibold outline-none placeholder:text-zinc-400"
            value={task.title}
            onChange={(e) => set({ title: e.target.value.replace(/\n/g, ' ') })}
            placeholder="Task title"
            aria-label="Title"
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
                onClick={() => set({ scheduled_date: value })}
              >
                {label}
              </button>
            ))}
            <input
              type="date"
              className="input w-auto flex-1 py-1"
              value={task.scheduled_date ?? ''}
              onChange={(e) => set({ scheduled_date: e.target.value || null })}
              aria-label="Do on"
            />
          </div>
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
      </div>
    </Modal>
  )
}
