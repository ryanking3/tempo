import { useMemo, useState } from 'react'
import { formatDuration } from '../lib/dates'
import { useFocus } from '../lib/focus'
import { addTask, blockTask, deleteTask, live, toggleTask, useStore } from '../lib/store'
import type { Recurrence, Task } from '../lib/types'
import { jiraHref, parseJiraInput, useAreas, useToday } from '../lib/ui'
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

  return (
    <Modal
      title="Task"
      onClose={onClose}
      footer={
        <>
          <button
            className="btn btn-danger"
            onClick={() => {
              deleteTask(id)
              onClose()
            }}
          >
            Delete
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
            Focus
          </button>
          <button
            className="btn"
            onClick={() => {
              blockTask(id, task.scheduled_date ?? today)
              onClose()
            }}
          >
            Block time
          </button>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-2.5 h-4 w-4"
            checked={task.done}
            onChange={() => toggleTask(id)}
            aria-label="Completed"
          />
          <input
            className="input font-medium"
            value={task.title}
            onChange={(e) => set({ title: e.target.value })}
            aria-label="Title"
          />
        </div>

        <textarea
          className="input min-h-20"
          value={task.notes}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder="Notes"
          aria-label="Notes"
        />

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
            <label className="label" htmlFor="t-scheduled">
              Do on
            </label>
            <input
              id="t-scheduled"
              type="date"
              className="input"
              value={task.scheduled_date ?? ''}
              onChange={(e) => set({ scheduled_date: e.target.value || null })}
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
          <div>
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
                className="h-4 w-4"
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
                ✕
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
