import { useMemo } from 'react'
import { live, useStore } from '../lib/store'
import { countdown, upcomingExams } from '../lib/study'
import { useToday, useUi } from '../lib/ui'
import { Icon } from './Icon'

/** Study mode: the next exams and how far off they are. Renders nothing otherwise. */
export function ExamCountdown() {
  const on = useStore((s) => s.settings.studyMode)
  const exams = useStore((s) => s.data.exams)
  const setView = useUi((s) => s.setView)
  const today = useToday()
  const next = useMemo(() => upcomingExams(live(exams), today).slice(0, 3), [exams, today])
  if (!on || !next.length) return null
  return (
    <div className="mt-3 flex items-center gap-1.5 overflow-x-auto" aria-label="Exams coming up">
      {next.map((e) => (
        <button
          key={e.id}
          className="chip shrink-0 cursor-pointer py-1 hover:bg-zinc-200 dark:hover:bg-zinc-700"
          onClick={() => setView('exams')}
          data-testid="exam-countdown"
        >
          <Icon name="cap" size={12} className="text-indigo-500" />
          <span className="font-medium">{e.name || 'Exam'}</span>
          {countdown(e.date, today)}
        </button>
      ))}
    </div>
  )
}
