import { useMemo } from 'react'
import { addDays, formatDuration, formatShortDate, formatWeek, weekStart } from '../lib/dates'
import { moveTaskToDay, useStore } from '../lib/store'
import { useToday, useUi } from '../lib/ui'
import { undoable } from '../lib/undo'
import { weekSummary } from '../lib/week'
import { Modal } from './Modal'

const SHOWN = 8

/** End-of-week review: what got done, where the time went, and what is left over. */
export function WeekReview({ onClose }: { onClose: () => void }) {
  const today = useToday()
  const date = useUi((s) => s.date) ?? today
  const data = useStore((s) => s.data)
  const studyMode = useStore((s) => s.settings.studyMode)
  const start = weekStart(date)
  const w = useMemo(() => weekSummary(data, start), [data, start])
  const next = addDays(start, 7)
  const studyMin = w.exams.reduce((sum, e) => sum + e.minutes, 0)

  return (
    <Modal
      title={`Review ${formatWeek(date, today).toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <span className="flex-1" />
          <button
            className="btn"
            disabled={!w.open.length}
            onClick={() =>
              undoable(`Moved ${w.open.length} to ${formatShortDate(next)}`, () =>
                w.open.forEach((t) => moveTaskToDay(t.id, next)),
              )
            }
          >
            Move all to next Monday
          </button>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-2 text-center" data-testid="week-summary">
        {[
          [w.done, 'done'],
          [w.open.length, 'left'],
          [w.focusMin ? formatDuration(w.focusMin) : '–', 'focus'],
        ].map(([value, label]) => (
          <div key={label} className="card py-3">
            <div className="text-xl font-semibold">{value}</div>
            <div className="text-xs text-zinc-500">{label}</div>
          </div>
        ))}
      </div>

      {w.areas.length > 0 && (
        <section aria-label="Done by area">
          <div className="section-title">Done by area</div>
          <div className="card divide-y divide-zinc-100 dark:divide-zinc-800">
            {w.areas.map((a) => (
              <div key={a.id ?? 'none'} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="h-2 w-2 shrink-0 rounded-full bg-zinc-400" style={a.color ? { background: a.color } : undefined} />
                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {a.done} done{a.focusMin > 0 && ` · ${formatDuration(a.focusMin)} focus`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {studyMode && w.exams.length > 0 && (
        <section aria-label="Study by subject">
          <div className="section-title">
            Study · {formatDuration(studyMin)}
          </div>
          <div className="card flex flex-col gap-3 p-3" data-testid="study-subjects">
            {w.exams.map((e) => (
              <div key={e.id} className="text-sm" data-testid="study-subject">
                <div className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate">{e.name}</span>
                  <span className="shrink-0 text-xs text-zinc-500 tabular-nums">
                    {e.sessions} session{e.sessions === 1 ? '' : 's'} · {formatDuration(e.minutes)}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-indigo-500"
                    style={{ width: `${Math.max(3, Math.round((e.minutes / (w.exams[0].minutes || 1)) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {studyMode && w.study.length > 0 && (
        <section aria-label="Study by topic">
          <div className="section-title">By topic</div>
          <div className="card divide-y divide-zinc-100 dark:divide-zinc-800">
            {w.study.map((s) => (
              <div key={s.key} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {s.topic} <span className="text-zinc-500">· {s.exam}</span>
                </span>
                <span className="shrink-0 text-xs text-zinc-500 tabular-nums">
                  {s.sessions} session{s.sessions === 1 ? '' : 's'} · {formatDuration(s.minutes)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {w.habits.length > 0 && (
        <section aria-label="Habits this week">
          <div className="section-title">Habits</div>
          <div className="flex flex-wrap gap-1.5">
            {w.habits.map((h) => (
              <span
                key={h.id}
                className={`chip py-1 ${
                  h.count >= h.target ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : ''
                }`}
              >
                {h.name} {h.count}/{h.target}
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="section-title">Unfinished · {w.open.length}</div>
      {w.open.length ? (
        <div className="card divide-y divide-zinc-100 dark:divide-zinc-800">
          {w.open.slice(0, SHOWN).map((t) => (
            <div key={t.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{t.title}</span>
              <span className="shrink-0 text-xs text-zinc-500">{formatShortDate(t.scheduled_date!)}</span>
            </div>
          ))}
          {w.open.length > SHOWN && (
            <div className="px-3 py-2 text-xs text-zinc-500">and {w.open.length - SHOWN} more</div>
          )}
        </div>
      ) : (
        <p className="text-sm text-zinc-500">Nothing left over from this week.</p>
      )}
    </Modal>
  )
}
