import { useMemo } from 'react'
import { Empty } from '../components/Empty'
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
      <h1 className="text-xl font-semibold">Inbox</h1>
      <p className="text-xs text-zinc-500">Captured, not yet filed. Tap an area to file a task.</p>
      {inbox.length ? (
        <div className="card mt-3">
          {inbox.map((t) => (
            <TaskRow
              key={t.id}
              task={t}
              below={areas.map((a) => (
                <button
                  key={a.id}
                  className="btn px-2 py-1 text-xs"
                  onClick={() => patch('tasks', t.id, { area_id: a.id })}
                  title={`Move to ${a.name}`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: a.color }} />
                  {a.name}
                </button>
              ))}
            />
          ))}
        </div>
      ) : (
        <div className="mt-3">
          <Empty icon="inbox" title="Inbox zero.">
            Anything you capture without an area lands here, ready to be filed. Add <b>#work</b> or another area as you type
            and it skips the inbox.
          </Empty>
        </div>
      )}
    </div>
  )
}
