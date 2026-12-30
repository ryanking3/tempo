import { useMemo, useState } from 'react'
import { Empty } from '../components/Empty'
import { Icon } from '../components/Icon'
import { InlineAdd } from '../components/InlineAdd'
import { addDays, formatDuration, formatShortDate } from '../lib/dates'
import { addExam, addTopic, deleteExam, generatePlan, live, useStore } from '../lib/store'
import { countdown, examProgress, WEEKDAYS } from '../lib/study'
import type { Exam, Topic } from '../lib/types'
import { useAreas, useToday } from '../lib/ui'
import { undoable } from '../lib/undo'

const WEIGHTS = [
  [1, 'Minor'],
  [2, 'Normal'],
  [3, 'Major'],
] as const
const CONFIDENCE = [
  [1, '1 · Lost'],
  [2, '2 · Shaky'],
  [3, '3 · OK'],
  [4, '4 · Good'],
  [5, '5 · Solid'],
] as const

function TopicRow({ exam, topic }: { exam: Exam; topic: Topic }) {
  const patch = useStore((s) => s.patch)
  const studies = useStore((s) => s.data.studies)
  const tasks = useStore((s) => s.data.tasks)
  const p = useMemo(() => examProgress(exam.id, live(studies), tasks, topic.id), [exam.id, studies, tasks, topic.id])
  const set = (changes: Partial<Topic>) =>
    patch('exams', exam.id, { topics: exam.topics.map((t) => (t.id === topic.id ? { ...t, ...changes } : t)) })
  const name = topic.name || 'topic'
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="topic-row">
      <input
        className="input-quiet min-w-32 flex-1"
        value={topic.name}
        onChange={(e) => set({ name: e.target.value })}
        aria-label="Topic name"
      />
      <div className="flex items-center gap-2">
        <select
          className="input w-auto py-1"
          value={topic.weight}
          onChange={(e) => set({ weight: Number(e.target.value) })}
          aria-label={`Weight of ${name}`}
          title="How much of the exam this is"
        >
          {WEIGHTS.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
        <select
          className="input w-auto py-1"
          value={topic.confidence}
          onChange={(e) => set({ confidence: Number(e.target.value) })}
          aria-label={`Confidence in ${name}`}
          title="How well you know it"
        >
          {CONFIDENCE.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
        <span className="w-9 text-right text-xs text-zinc-500 tabular-nums" title="Sessions done">
          {p.total ? `${p.done}/${p.total}` : ''}
        </span>
        <button
          className="btn btn-ghost px-2 text-zinc-400"
          aria-label={`Remove ${name}`}
          onClick={() =>
            undoable(`Removed “${name}”`, () =>
              patch('exams', exam.id, { topics: exam.topics.filter((t) => t.id !== topic.id) }),
            )
          }
        >
          <Icon name="x" size={14} />
        </button>
      </div>
    </div>
  )
}

function ExamCard({ exam, open, onToggle }: { exam: Exam; open: boolean; onToggle: () => void }) {
  const patch = useStore((s) => s.patch)
  const studies = useStore((s) => s.data.studies)
  const tasks = useStore((s) => s.data.tasks)
  const areas = useAreas()
  const today = useToday()
  const p = useMemo(() => examProgress(exam.id, live(studies), tasks), [exam.id, studies, tasks])
  const past = exam.date < today
  const name = exam.name || 'exam'

  const plan = () =>
    undoable(
      () => {
        const now = examProgress(exam.id, live(useStore.getState().data.studies), useStore.getState().data.tasks)
        const open = now.total - now.done
        return open
          ? `Planned ${open} study session${open === 1 ? '' : 's'}`
          : 'Nothing to plan: add topics and study time before the exam'
      },
      () => generatePlan(exam.id, today),
    )

  return (
    <div className="card p-2" data-testid="exam-card">
      <div className="flex items-center gap-1">
        <button
          className="btn btn-ghost h-8 w-8 shrink-0 px-0 text-zinc-400"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} details of ${name}`}
        >
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} />
        </button>
        <input
          className="input-quiet min-w-0 flex-1 font-medium"
          value={exam.name}
          onChange={(e) => patch('exams', exam.id, { name: e.target.value })}
          aria-label="Exam name"
        />
        <span className={`chip shrink-0 py-1 ${past ? '' : 'text-indigo-700 dark:text-indigo-300'}`} data-testid="exam-when">
          {countdown(exam.date, today)}
        </span>
        <button
          className="btn btn-ghost shrink-0 px-2 text-zinc-400"
          aria-label={`Delete ${name}`}
          onClick={() => undoable(`Deleted “${name}”`, () => deleteExam(exam.id))}
        >
          <Icon name="trash" size={14} />
        </button>
      </div>
      <p className="px-2 pb-1 text-xs text-zinc-500" data-testid="exam-summary">
        {formatShortDate(exam.date)}
        {p.total > 0 && ` · ${p.done} of ${p.total} sessions done`}
        {p.leftMin > 0 && ` · ${formatDuration(p.leftMin)} left`}
      </p>

      {open && (
        <div className="space-y-4 px-2 pt-2 pb-2">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor={`date-${exam.id}`}>
                Date
              </label>
              <input
                id={`date-${exam.id}`}
                type="date"
                className="input"
                value={exam.date}
                onChange={(e) => e.target.value && patch('exams', exam.id, { date: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor={`area-${exam.id}`}>
                Area for its tasks
              </label>
              <select
                id={`area-${exam.id}`}
                className="input"
                value={exam.area_id ?? ''}
                onChange={(e) => patch('exams', exam.id, { area_id: e.target.value || null })}
              >
                <option value="">None (Inbox)</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor={`len-${exam.id}`}>
                Session length
              </label>
              <select
                id={`len-${exam.id}`}
                className="input"
                value={exam.session_min}
                onChange={(e) => patch('exams', exam.id, { session_min: Number(e.target.value) })}
              >
                {[30, 45, 60, 90, 120].map((m) => (
                  <option key={m} value={m}>
                    {formatDuration(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="label">Topics</div>
            <div className="space-y-1">
              {exam.topics.map((t) => (
                <TopicRow key={t.id} exam={exam} topic={t} />
              ))}
              <InlineAdd placeholder="Add topic…" label={`Add topic to ${name}`} onAdd={(n) => addTopic(exam.id, n)} />
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              Major topics and ones you are less sure of get more sessions.
            </p>
          </div>

          <div>
            <div className="label">Study hours a day</div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((day, i) => (
                <label key={day} className="block text-center text-[11px] text-zinc-500">
                  {day}
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={16}
                    step={0.5}
                    className="input mt-0.5 px-1 text-center"
                    value={(exam.availability[i] ?? 0) / 60}
                    aria-label={`Study hours on ${day}`}
                    onChange={(e) => {
                      const hours = Math.min(16, Math.max(0, Number(e.target.value) || 0))
                      const availability = WEEKDAYS.map((_, d) => exam.availability[d] ?? 0)
                      availability[i] = Math.round(hours * 60)
                      patch('exams', exam.id, { availability })
                    }}
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-40 flex-1 text-xs text-zinc-500">
              {past
                ? 'This exam has passed.'
                : p.total
                  ? 'Updating keeps finished sessions and replans the rest from today.'
                  : 'Creates a study task on each day up to the exam. Move or change them like any task.'}
            </p>
            <button className="btn btn-primary" disabled={past || !exam.topics.length} onClick={plan}>
              {p.total ? 'Update plan' : 'Plan study sessions'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function ExamsView() {
  const table = useStore((s) => s.data.exams)
  const today = useToday()
  const exams = useMemo(() => live(table).sort((a, b) => a.date.localeCompare(b.date)), [table])
  const upcoming = exams.filter((e) => e.date >= today)
  const past = exams.filter((e) => e.date < today).reverse()
  /** Undefined until chosen: the soonest exam starts open. */
  const [openId, setOpenId] = useState<string | null | undefined>(undefined)
  const open = openId === undefined ? upcoming[0]?.id : openId
  const [name, setName] = useState('')
  const [date, setDate] = useState(() => addDays(today, 28))

  const card = (e: Exam) => (
    <ExamCard key={e.id} exam={e} open={open === e.id} onToggle={() => setOpenId(open === e.id ? null : e.id)} />
  )

  return (
    <div>
      <h1 className="text-xl font-semibold">Exams</h1>
      <p className="text-xs text-zinc-500">
        Add an exam and its topics, and Tempo plans study sessions for the days before it.
      </p>

      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim() || !date) return
          setOpenId(addExam(name.trim(), date).id)
          setName('')
        }}
      >
        <div className="min-w-40 flex-1">
          <label className="label" htmlFor="exam-name">
            New exam
          </label>
          <input
            id="exam-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Cardiology"
          />
        </div>
        <div>
          <label className="label" htmlFor="exam-date">
            Exam date
          </label>
          <input id="exam-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <button className="btn btn-primary h-[38px]" disabled={!name.trim() || !date}>
          Add exam
        </button>
      </form>

      {exams.length === 0 && (
        <div className="mt-4">
          <Empty icon="cap" title="No exams yet.">
            Add one above with its date. You get a countdown on your day, and can list its topics to spread the study out
            before it.
          </Empty>
        </div>
      )}

      {upcoming.length > 0 && (
        <>
          <div className="section-title">Coming up · {upcoming.length}</div>
          <div className="space-y-2">{upcoming.map(card)}</div>
        </>
      )}
      {past.length > 0 && (
        <>
          <div className="section-title">Past · {past.length}</div>
          <div className="space-y-2">{past.map(card)}</div>
        </>
      )}
    </div>
  )
}
