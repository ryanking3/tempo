import { useMemo, useState } from 'react'
import { Empty } from '../components/Empty'
import { Icon } from '../components/Icon'
import { listNotes, notePreview, noteTitle } from '../lib/notes'
import { addNote, live, useStore } from '../lib/store'
import { useUi } from '../lib/ui'
import { undoable } from '../lib/undo'

const when = (iso: string): string => {
  const d = new Date(iso)
  const sameDay = d.toDateString() === new Date().toDateString()
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/**
 * Notes, separate from tasks. A list beside the open note on a wide window;
 * on a phone, the list, then the note. The first line of a note is its title.
 */
export function NotesView() {
  const table = useStore((s) => s.data.notes)
  const patch = useStore((s) => s.patch)
  const remove = useStore((s) => s.remove)
  const [query, setQuery] = useState('')
  const openId = useUi((s) => s.noteId)
  const setOpenId = useUi((s) => s.openNote)

  const all = useMemo(() => live(table), [table])
  const notes = useMemo(() => listNotes(all, query), [all, query])
  const open = openId ? table[openId] : undefined
  const current = open && !open.deleted ? open : undefined

  const create = () => {
    setQuery('')
    setOpenId(addNote().id)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={`items-center gap-2 ${current ? 'hidden md:flex' : 'flex'}`}>
        <h1 className="text-xl font-semibold">Notes</h1>
        <span className="flex-1" />
        <button className="btn btn-primary px-2.5" onClick={create}>
          <Icon name="plus" size={15} />
          New note
        </button>
      </div>

      <div className="mt-3 grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-[18rem_minmax(0,1fr)]">
        <div className={`min-h-0 min-w-0 flex-col ${current ? 'hidden md:flex' : 'flex'}`}>
          <input
            className="input mb-2"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes"
            aria-label="Search notes"
          />
          {notes.length ? (
            <div className="card min-h-0 overflow-y-auto" data-testid="note-list">
              {notes.map((n) => (
                <button
                  key={n.id}
                  aria-current={n.id === current?.id ? 'true' : undefined}
                  onClick={() => setOpenId(n.id)}
                  className={`block w-full cursor-pointer border-b border-zinc-100 px-3 py-2 text-left last:border-b-0 dark:border-zinc-800 ${
                    n.id === current?.id ? 'bg-indigo-50 dark:bg-indigo-950/60' : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                  }`}
                  data-testid="note-item"
                >
                  <div className="truncate text-sm font-medium">{noteTitle(n.body)}</div>
                  <div className="flex gap-2 text-xs text-zinc-500">
                    <span className="shrink-0 tabular-nums">{when(n.updated_at)}</span>
                    <span className="truncate">{notePreview(n.body)}</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            all.length ? (
              <Empty icon="search" title="No notes match that search." compact>
                Search looks in titles and in the text of every note.
              </Empty>
            ) : (
              <Empty
                icon="note"
                title="No notes yet"
                action={
                  <button className="btn btn-primary" onClick={create}>
                    <Icon name="plus" size={15} />
                    Write the first one
                  </button>
                }
              >
                Somewhere for what is not a task: meeting notes, lists, things you learnt today.
              </Empty>
            )
          )}
        </div>

        <div className={`min-h-0 min-w-0 flex-col ${current ? 'flex' : 'hidden md:flex'}`}>
          {current ? (
            <>
              <div className="mb-2 flex items-center gap-2">
                <button className="btn btn-ghost px-2 md:hidden" onClick={() => setOpenId(null)} aria-label="Back to notes">
                  <Icon name="chevron-left" />
                  Notes
                </button>
                <span className="flex-1 text-xs text-zinc-500">Edited {when(current.updated_at)}</span>
                <button
                  className="btn btn-ghost px-2 text-zinc-500"
                  aria-label="Delete note"
                  title="Delete note"
                  onClick={() => {
                    undoable(`Deleted “${noteTitle(current.body)}”`, () => remove('notes', current.id))
                    setOpenId(null)
                  }}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
              <textarea
                // A new key per note, so the cursor and scroll do not carry over.
                key={current.id}
                className="card min-h-0 flex-1 resize-none p-4 text-base leading-relaxed outline-none focus-visible:outline-none md:text-sm"
                value={current.body}
                onChange={(e) => patch('notes', current.id, { body: e.target.value })}
                placeholder={'Title\nStart writing…'}
                aria-label="Note"
                autoFocus
              />
            </>
          ) : (
            <div className="card flex flex-1 items-center justify-center text-sm text-zinc-500">
              Pick a note, or start a new one.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
