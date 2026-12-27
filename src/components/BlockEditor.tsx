import { useState } from 'react'
import { formatTime } from '../lib/dates'
import { clampStart } from '../lib/layout'
import { addBlock, toggleTask, useStore } from '../lib/store'
import { useUi } from '../lib/ui'
import { Modal } from './Modal'

/** An existing block by id, or the position of a new free-form block. */
export type BlockDraft = { id: string } | { date: string; start_min: number; duration_min: number }

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240]

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function BlockEditor({ draft, onClose }: { draft: BlockDraft; onClose: () => void }) {
  const existing = useStore((s) => ('id' in draft ? s.data.blocks[draft.id] : undefined))
  const task = useStore((s) => (existing?.task_id ? s.data.tasks[existing.task_id] : undefined))
  const patch = useStore((s) => s.patch)
  const remove = useStore((s) => s.remove)
  const editTask = useUi((s) => s.editTask)

  const initial = existing ?? (draft as Exclude<BlockDraft, { id: string }>)
  const [label, setLabel] = useState(existing?.label ?? '')
  const [start, setStart] = useState(formatTime(initial.start_min))
  const [duration, setDuration] = useState(initial.duration_min)

  const save = () => {
    const start_min = clampStart(toMinutes(start), duration)
    if (existing) {
      patch('blocks', existing.id, { label: label.trim(), start_min, duration_min: duration })
    } else {
      addBlock({ date: initial.date, start_min, duration_min: duration, task_id: null, label: label.trim() })
    }
    onClose()
  }

  return (
    <Modal
      title={existing ? 'Time block' : 'New time block'}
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
        {task ? (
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
            />
          </div>
          <div>
            <label className="label" htmlFor="block-duration">
              Duration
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
                    {d < 60 ? `${d} min` : `${d / 60} h`}
                  </option>
                ))}
            </select>
          </div>
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
