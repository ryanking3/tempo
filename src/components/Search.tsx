import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDay } from '../lib/dates'
import { search, type Result, type Scope } from '../lib/search'
import { useStore } from '../lib/store'
import { useToday, useUi } from '../lib/ui'
import { Empty } from './Empty'
import { Icon, type IconName } from './Icon'

const SCOPES: [Scope, string][] = [
  ['all', 'Everything'],
  ['tasks', 'Tasks'],
  ['backlog', 'Backlog'],
  ['done', 'Done'],
  ['calendar', 'Calendar'],
  ['notes', 'Notes'],
]

const KIND_ICON: Record<Result['kind'], IconName> = { task: 'habits', block: 'clock', note: 'note' }

/**
 * One search over tasks, time blocks and notes. Opening a result goes to it:
 * a task's details, the day a block is on, or the note.
 */
export function Search({ onClose }: { onClose: () => void }) {
  const data = useStore((s) => s.data)
  const today = useToday()
  const { editTask, setView, setDate, setMode, openNote } = useUi()
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<Scope>('all')
  const [cursor, setCursor] = useState(0)
  const list = useRef<HTMLDivElement>(null)

  const results = useMemo(() => search(data, query, scope), [data, query, scope])
  const active = Math.min(cursor, Math.max(results.length - 1, 0))

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const open = (r: Result) => {
    onClose()
    if (r.kind === 'task') editTask(r.id)
    else if (r.kind === 'note') openNote(r.id)
    else {
      setDate(r.date === today ? null : r.date)
      setMode('day')
      setView('today')
    }
  }

  const browsing = !query.trim() && (scope === 'backlog' || scope === 'done')

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-3 md:pt-[12vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        className="flex max-h-[80dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl dark:border dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-center gap-2 border-b border-zinc-200 px-3 dark:border-zinc-800">
          <Icon name="search" className="text-zinc-400" />
          <input
            className="w-full bg-transparent py-3 text-base outline-none focus-visible:outline-none"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setCursor(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setCursor(Math.min(active + 1, results.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setCursor(Math.max(active - 1, 0))
              } else if (e.key === 'Enter' && results[active]) {
                open(results[active])
              } else if (e.key === 'Escape') {
                onClose()
              }
            }}
            placeholder="Search tasks, calendar and notes"
            aria-label="Search"
            autoFocus
          />
          <button className="btn btn-ghost h-8 w-8 shrink-0 px-0 text-zinc-500" onClick={onClose} aria-label="Close">
            <Icon name="x" size={16} />
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto border-b border-zinc-200 px-3 py-2 dark:border-zinc-800" aria-label="Search in">
          {SCOPES.map(([id, label]) => (
            <button
              key={id}
              aria-pressed={scope === id}
              className={`shrink-0 cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                scope === id
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                  : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
              onClick={() => {
                setScope(id)
                setCursor(0)
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div ref={list} className="min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox" aria-label="Results">
          {results.map((r, i) => (
            <button
              key={`${r.kind}:${r.id}`}
              role="option"
              aria-selected={i === active}
              onClick={() => open(r)}
              onMouseMove={() => setCursor(i)}
              className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left ${
                i === active ? 'bg-indigo-50 dark:bg-indigo-950/60' : ''
              }`}
              data-testid="search-result"
            >
              <Icon name={KIND_ICON[r.kind]} size={16} className="text-zinc-400" />
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm ${r.done ? 'text-zinc-400 line-through' : ''}`}>{r.title}</span>
                {r.detail && <span className="block truncate text-xs text-zinc-500">{r.detail}</span>}
              </span>
              {r.date && <span className="chip shrink-0">{formatDay(r.date, today)}</span>}
            </button>
          ))}
          {!results.length && (
            <div className="p-3">
              {query.trim() ? (
                <Empty icon="search" title="Nothing matches." compact>
                  Try fewer words, or another list above.
                </Empty>
              ) : browsing ? (
                scope === 'backlog' ? (
                  <Empty icon="check" title="The backlog is empty." compact>
                    Every open task has a day or a deadline.
                  </Empty>
                ) : (
                  <Empty icon="list" title="Nothing done yet." compact>
                    Finished tasks collect here.
                  </Empty>
                )
              ) : (
                <Empty icon="search" title="Type to search." compact>
                  Tasks, notes and time blocks. Backlog and Done list everything in them.
                </Empty>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
