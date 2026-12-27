import { useMemo, useState } from 'react'
import { TaskRow } from '../components/TaskRow'
import { addArea, addProject, addTask, deleteArea, deleteProject, live, useStore } from '../lib/store'
import { AREA_COLORS, type Area } from '../lib/types'
import { useAreas, useTasks } from '../lib/ui'

function InlineAdd({ placeholder, onAdd }: { placeholder: string; onAdd: (value: string) => void }) {
  const [value, setValue] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!value.trim()) return
        onAdd(value.trim())
        setValue('')
      }}
    >
      <input
        className="input py-1.5"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </form>
  )
}

function AreaSection({ area }: { area: Area }) {
  const tasks = useTasks({ ignoreFilter: true })
  const projectsTable = useStore((s) => s.data.projects)
  const patch = useStore((s) => s.patch)
  const [editing, setEditing] = useState(false)

  const open = useMemo(() => tasks.filter((t) => !t.done && t.area_id === area.id), [tasks, area.id])
  const projects = useMemo(
    () =>
      live(projectsTable)
        .filter((p) => p.area_id === area.id && !p.archived)
        .sort((a, b) => a.sort - b.sort),
    [projectsTable, area.id],
  )
  const loose = open.filter((t) => !t.project_id || !projects.some((p) => p.id === t.project_id))

  return (
    <section className="mt-5">
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 rounded-full" style={{ background: area.color }} />
        {editing ? (
          <input
            className="input max-w-48 py-1 font-semibold"
            value={area.name}
            onChange={(e) => patch('areas', area.id, { name: e.target.value })}
            aria-label="Area name"
            autoFocus
          />
        ) : (
          <h2 className="font-semibold">{area.name}</h2>
        )}
        <span className="text-xs text-zinc-500">{open.length} open</span>
        <button className="btn btn-ghost ml-auto px-2 py-1 text-xs" onClick={() => setEditing(!editing)}>
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>

      {editing && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {AREA_COLORS.map((c) => (
            <button
              key={c}
              aria-label={`Colour ${c}`}
              className={`h-6 w-6 cursor-pointer rounded-full ${area.color === c ? 'ring-2 ring-zinc-400 ring-offset-2 dark:ring-offset-zinc-950' : ''}`}
              style={{ background: c }}
              onClick={() => patch('areas', area.id, { color: c })}
            />
          ))}
          <button
            className="btn btn-danger ml-auto text-xs"
            onClick={() => {
              if (confirm(`Delete "${area.name}"? Its tasks move to the Inbox.`)) deleteArea(area.id)
            }}
          >
            Delete area
          </button>
        </div>
      )}

      <div className="card mt-2">
        {loose.map((t) => (
          <TaskRow key={t.id} task={t} hideArea />
        ))}
        <div className="p-2">
          <InlineAdd placeholder={`Add to ${area.name}…`} onAdd={(title) => addTask({ title, area_id: area.id })} />
        </div>
      </div>

      {projects.map((p) => (
        <div key={p.id} className="mt-3 ml-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            {p.name}
            {editing && (
              <button
                className="btn btn-danger px-2 py-0.5 text-xs"
                onClick={() => {
                  if (confirm(`Delete project "${p.name}"? Its tasks stay in ${area.name}.`)) deleteProject(p.id)
                }}
              >
                Delete
              </button>
            )}
          </div>
          <div className="card mt-1">
            {open
              .filter((t) => t.project_id === p.id)
              .map((t) => (
                <TaskRow key={t.id} task={t} hideArea />
              ))}
            <div className="p-2">
              <InlineAdd
                placeholder={`Add to ${p.name}…`}
                onAdd={(title) => addTask({ title, area_id: area.id, project_id: p.id })}
              />
            </div>
          </div>
        </div>
      ))}

      <div className="mt-2 ml-4 max-w-64">
        <InlineAdd placeholder="New project…" onAdd={(name) => addProject(area.id, name)} />
      </div>
    </section>
  )
}

export function AreasView() {
  const areas = useAreas()
  const filter = useStore((s) => s.settings.areaFilter)
  const shown = filter ? areas.filter((a) => a.id === filter) : areas
  return (
    <div>
      <h1 className="text-xl font-semibold">Areas</h1>
      <p className="text-xs text-zinc-500">Everything open, by area and project.</p>
      {shown.map((a) => (
        <AreaSection key={a.id} area={a} />
      ))}
      <div className="mt-6 max-w-64">
        <InlineAdd placeholder="New area…" onAdd={(name) => addArea(name)} />
      </div>
    </div>
  )
}
