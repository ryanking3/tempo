import { useMemo } from 'react'
import { TaskRow } from '../components/TaskRow'
import { useStore } from '../lib/store'
import { useAreas, useTasks } from '../lib/ui'

/** Captured tasks that have no area yet. Triage is assigning one. */
export function InboxView() {
  const tasks = useTasks({ ignoreFilter: true })
  const areas = useAreas()
  const patch = useStore((s) => s.patch)
  const inbox = useMemo(() => tasks.filter((t) => !t.done && !t.area_id), [tasks])

  return (
    <div>
      <h1 className="text-lg font-semibold">Inbox</h1>
      <p className="text-xs text-zinc-500">Tasks without an area. Pick one to file each task.</p>
      {inbox.length ? (
        <div className="card mt-3">
          {inbox.map((t) => (
            <TaskRow
              key={t.id}
              task={t}
              actions={areas.map((a) => (
                <button
                  key={a.id}
                  className="btn px-2 py-1 text-xs"
                  onClick={() => patch('tasks', t.id, { area_id: a.id })}
                  title={`Move to ${a.name}`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: a.color }} />
                  <span className="hidden sm:inline">{a.name}</span>
                </button>
              ))}
            />
          ))}
        </div>
      ) : (
        <div className="card mt-3 px-4 py-8 text-center text-sm text-zinc-500">Inbox zero.</div>
      )}
    </div>
  )
}
