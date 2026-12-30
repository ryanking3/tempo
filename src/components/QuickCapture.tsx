import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDay, formatDuration, formatTime, nowMinutes } from '../lib/dates'
import { parseCapture } from '../lib/parse'
import { createRecognition, normalizeSpeech, speechSupported, type Recognition } from '../lib/speech'
import { capture, useStore } from '../lib/store'
import { useAreas, useToday, useUi } from '../lib/ui'
import { Icon } from './Icon'

/** Single-line capture. Typing shows what the parser understood before saving. */
export function QuickCapture() {
  const text = useUi((s) => s.draft)
  const setText = useUi((s) => s.setDraft)
  const ref = useRef<HTMLInputElement>(null)
  const recognition = useRef<Recognition | null>(null)
  const [listening, setListening] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const areas = useAreas()
  const today = useToday()
  const view = useUi((s) => s.view)
  const viewDate = useUi((s) => s.date)
  const areaFilter = useStore((s) => s.settings.areaFilter)
  const parsed = useMemo(() => parseCapture(text, areas, today, nowMinutes()), [text, areas, today])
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

  const voice = speechSupported()
  const setCreating = useUi((s) => s.setCreating)

  /** Opens the full form, filled in with whatever has been typed so far. */
  const openDetails = () => {
    setCreating({
      title: parsed.title,
      area_id: parsed.area_id ?? areaFilter,
      scheduled_date: parsed.scheduled_date ?? (view === 'today' ? (viewDate ?? today) : null),
      due_date: parsed.due_date,
      priority: parsed.priority,
      estimate_min: parsed.estimate_min,
      jira_key: parsed.jira_key,
      jira_url: parsed.jira_url,
      recurrence: parsed.recurrence,
      ...(parsed.start_min !== null
        ? { slot: { start_min: parsed.start_min, duration_min: parsed.estimate_min ?? 30 } }
        : {}),
    })
    setText('')
  }

  return (
    <form
      className="min-w-0 flex-1"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <div className="relative">
        <Icon name="plus" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
        <input
          ref={ref}
          className={`input py-2.5 pl-10 ${voice ? 'pr-20' : 'pr-11'}`}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.shiftKey) {
              e.preventDefault()
              openDetails()
            }
          }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a task…"
          aria-label="Quick capture"
          enterKeyHint="done"
          autoCapitalize="sentences"
        />
        <button
          type="button"
          className={`absolute top-1/2 ${voice ? 'right-10' : 'right-1.5'} flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800`}
          onClick={openDetails}
          aria-label="Add with details"
          title="Add with all details (Shift+Enter)"
        >
          <Icon name="pencil" size={16} />
        </button>
        {voice && (
          <button
            type="button"
            className={`absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md ${
              listening
                ? 'animate-pulse bg-red-500 text-white'
                : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
            onClick={toggleVoice}
            aria-pressed={listening}
            aria-label={listening ? 'Stop voice input' : 'Voice input'}
            title="Voice input"
          >
            <Icon name={listening ? 'stop' : 'mic'} />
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

/**
 * Tokens the parser understands, offered as taps so the syntax need not be
 * memorised. Shown while a task is being typed.
 */
export function CaptureHints() {
  const text = useUi((s) => s.draft)
  const setText = useUi((s) => s.setDraft)
  const areas = useAreas()
  const hints = ['today', 'tomorrow', 'at 3pm', '30m', ...areas.map((a) => `#${a.name.toLowerCase()}`), 'p1', 'due fri', 'daily']
  return (
    <div className="flex items-center gap-1 overflow-x-auto text-xs" data-testid="capture-hints" aria-label="Add to the task">
      <span className="shrink-0 text-zinc-400">Add</span>
      {hints.map((token) => (
        <button
          key={token}
          type="button"
          className="shrink-0 cursor-pointer rounded-full border border-dashed border-zinc-300 px-2.5 py-0.5 text-zinc-500 hover:border-indigo-400 hover:text-indigo-600 dark:border-zinc-700"
          // Keep the keyboard open: do not let the tap move focus off the input.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setText(`${text.trimEnd()} ${token} `)}
        >
          {token}
        </button>
      ))}
    </div>
  )
}
