import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDay, formatDuration, formatTime } from '../lib/dates'
import { parseCapture } from '../lib/parse'
import { createRecognition, normalizeSpeech, speechSupported, type Recognition } from '../lib/speech'
import { capture, useStore } from '../lib/store'
import { useAreas, useToday, useUi } from '../lib/ui'

/** Single-line capture. Typing shows what the parser understood before saving. */
export function QuickCapture() {
  const [text, setText] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const recognition = useRef<Recognition | null>(null)
  const [listening, setListening] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const areas = useAreas()
  const today = useToday()
  const view = useUi((s) => s.view)
  const viewDate = useUi((s) => s.date)
  const areaFilter = useStore((s) => s.settings.areaFilter)
  const parsed = useMemo(() => parseCapture(text, areas, today), [text, areas, today])
  const area = areas.find((a) => a.id === parsed.area_id)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing = el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
      if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'n' || e.key === '/')) {
        e.preventDefault()
        ref.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => () => recognition.current?.abort(), [])

  /** Dictates into the box. The text is left there to check before saving. */
  const toggleVoice = () => {
    if (listening) {
      recognition.current?.stop()
      return
    }
    const r = createRecognition()
    if (!r) return
    recognition.current = r
    setVoiceError(null)
    r.onresult = (event) => {
      const spoken = Array.from(event.results, (result) => result[0].transcript).join(' ')
      setText(normalizeSpeech(spoken))
    }
    r.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceError('Microphone access is blocked. Allow it for this site to use voice.')
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setVoiceError(`Voice input failed (${event.error}).`)
      }
    }
    r.onend = () => {
      setListening(false)
      ref.current?.focus()
    }
    try {
      r.start()
      setListening(true)
    } catch {
      setVoiceError('Voice input could not start.')
    }
  }

  const submit = () => {
    // Captured from the Today view, an undated task lands on the day being viewed.
    const fallback = {
      area_id: areaFilter,
      scheduled_date: view === 'today' ? (viewDate ?? today) : null,
    }
    if (capture(parsed, fallback)) setText('')
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <div className="flex gap-2">
      <input
        ref={ref}
        className="input py-2.5"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Add a task…  e.g. Call dentist tomorrow at 3pm 30m #personal"
        aria-label="Quick capture"
        enterKeyHint="done"
        autoCapitalize="sentences"
      />
      {speechSupported() && (
        <button
          type="button"
          className={`btn shrink-0 px-3 ${listening ? 'btn-danger animate-pulse' : ''}`}
          onClick={toggleVoice}
          aria-pressed={listening}
          aria-label={listening ? 'Stop voice input' : 'Voice input'}
          title="Voice input"
        >
          {listening ? '■' : '🎙'}
        </button>
      )}
      </div>
      {voiceError && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{voiceError}</p>}
      {text.trim() && (
        <div className="mt-1.5 flex flex-wrap gap-1 text-xs" data-testid="capture-preview">
          {area && (
            <span className="chip">
              <span className="h-2 w-2 rounded-full" style={{ background: area.color }} />
              {area.name}
            </span>
          )}
          {parsed.scheduled_date && <span className="chip">{formatDay(parsed.scheduled_date, today)}</span>}
          {parsed.start_min !== null && <span className="chip">at {formatTime(parsed.start_min)}</span>}
          {parsed.due_date && <span className="chip">Due {formatDay(parsed.due_date, today)}</span>}
          {parsed.estimate_min && <span className="chip">{formatDuration(parsed.estimate_min)}</span>}
          {parsed.priority > 0 && <span className="chip">{'!'.repeat(parsed.priority)} priority</span>}
          {parsed.recurrence && <span className="chip">↻ {parsed.recurrence}</span>}
          {parsed.jira_key && <span className="chip">{parsed.jira_key}</span>}
        </div>
      )}
    </form>
  )
}
