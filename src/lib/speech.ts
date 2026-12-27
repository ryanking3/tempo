/** The parts of the browser speech-recognition API that Tempo uses. */
export interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type RecognitionCtor = new () => Recognition

const ctor = (): RecognitionCtor | undefined => {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export const speechSupported = (): boolean => Boolean(ctor())

export function createRecognition(): Recognition | null {
  const C = ctor()
  if (!C) return null
  const r = new C()
  r.lang = navigator.language || 'en-GB'
  r.interimResults = true
  r.continuous = false
  return r
}

const NUMBER_WORDS: Record<string, string> = { one: '1', two: '2', three: '3' }

/**
 * Turns dictated text into what the capture parser expects: drops the full
 * stop dictation adds, joins "3 PM" into "3pm", and maps spoken forms of the
 * `#area` and `p1` tokens.
 */
export function normalizeSpeech(text: string): string {
  return text
    .trim()
    .replace(/[.!?]+$/, '')
    .replace(/(\d{1,2}(?::\d{2})?)\s*([ap])\.?\s?m\.?(?=\s|$)/gi, (_m, time: string, ap: string) => `${time}${ap.toLowerCase()}m`)
    .replace(/\bhash ?tag\s+(\w+)/gi, '#$1')
    .replace(/\bpriority\s+(one|two|three|[123])\b/gi, (_m, n: string) => `p${NUMBER_WORDS[n.toLowerCase()] ?? n}`)
    .replace(/\s+/g, ' ')
}
