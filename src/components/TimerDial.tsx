import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { angleOf, laps, lengthText, pressAt, snap, snapPress, turn, TURN_DEG } from '../lib/dial'
import { MAX_TIMER_MIN } from '../lib/focus'

const SIZE = 280
const C = SIZE / 2
const R = 112
const STROKE = 16
const LEN = 2 * Math.PI * R
const TICKS = Array.from({ length: 60 }, (_, i) => i)

const TONES = {
  focus: { from: '#6366f1', to: '#a855f7', glow: 'bg-indigo-500/25', lit: 'stroke-indigo-400' },
  break: { from: '#10b981', to: '#22d3ee', glow: 'bg-emerald-500/25', lit: 'stroke-emerald-400' },
}

interface Props {
  tone: 'focus' | 'break'
  /** Minutes on the dial. */
  value: number
  /** Given while a length is being set: the dial can be turned. */
  onChange?: (minutes: number) => void
  /** Given while counting down: how much of the time is left, 1 to 0. Replaces `value` on the ring. */
  left?: number
  paused?: boolean
  /** Shown in the middle of the ring. */
  children: ReactNode
}

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A kitchen-timer dial. One turn is an hour; keep turning past twelve for
 * more. The ring follows the finger exactly while the value snaps to whole
 * minutes (a single press lands on the nearest five), then the ring settles onto the value when let go.
 */
export function TimerDial({ tone, value, onChange, left, paused, children }: Props) {
  const setting = onChange !== undefined && left === undefined
  /** Minutes the ring is drawn at: the finger's position, or on its way to `value`. */
  const [shown, setShown] = useState(value)
  const [dragging, setDragging] = useState(false)
  const shownRef = useRef(value)
  const drag = useRef<{ raw: number; deg: number; travelled: number } | null>(null)
  const frame = useRef(0)

  const show = (m: number) => {
    shownRef.current = m
    setShown(m)
  }

  /** Eases the ring to a value. */
  const settle = useCallback((to: number) => {
    cancelAnimationFrame(frame.current)
    const from = shownRef.current
    const ms = reducedMotion() ? 0 : 420
    const t0 = performance.now()
    const step = (t: number) => {
      const k = ms ? Math.min(1, (t - t0) / ms) : 1
      const eased = 1 - Math.pow(1 - k, 4)
      const m = from + (to - from) * eased
      shownRef.current = m
      setShown(m)
      if (k < 1) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }, [])

  // A value set from outside (a preset, typing, the keyboard) winds the ring round to it.
  useEffect(() => {
    if (!drag.current) settle(value)
    return () => cancelAnimationFrame(frame.current)
  }, [value, settle])

  /** A turn settles on any whole minute; a single press on the nearest five. */
  const tidy = (raw: number, turned: boolean) => (turned ? snap : snapPress)(raw, MAX_TIMER_MIN)

  const commit = (raw: number, turned: boolean) => {
    const v = tidy(raw, turned)
    if (v === value) return
    onChange?.(v)
    navigator.vibrate?.(4)
  }

  const degAt = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return angleOf(e.clientX, e.clientY, box.left + box.width / 2, box.top + box.height / 2)
  }

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!setting) return
    e.currentTarget.setPointerCapture(e.pointerId)
    cancelAnimationFrame(frame.current)
    const deg = degAt(e)
    const raw = pressAt(shownRef.current, deg, MAX_TIMER_MIN)
    drag.current = { raw, deg, travelled: 0 }
    setDragging(true)
    show(raw)
    commit(raw, false)
  }

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag.current) return
    const deg = degAt(e)
    const raw = turn(drag.current.raw, drag.current.deg, deg, MAX_TIMER_MIN)
    const step = Math.abs(deg - drag.current.deg)
    const travelled = drag.current.travelled + Math.min(step, 360 - step)
    drag.current = { raw, deg, travelled }
    show(raw)
    commit(raw, travelled > TURN_DEG)
  }

  const onPointerUp = () => {
    if (!drag.current) return
    const { raw, travelled } = drag.current
    drag.current = null
    setDragging(false)
    settle(tidy(raw, travelled > TURN_DEG))
  }

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    const steps: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }
    const to = e.key === 'Home' ? 1 : e.key === 'End' ? MAX_TIMER_MIN : e.key in steps ? value + steps[e.key] : null
    if (to === null) return
    e.preventDefault()
    onChange?.(Math.max(1, Math.min(MAX_TIMER_MIN, to)))
  }

  const { full, part } = setting ? laps(shown) : { full: 0, part: Math.max(0, Math.min(1, left ?? 0)) }
  const knob = (shown * 6 * Math.PI) / 180
  const colors = TONES[tone]
  const gradient = `timer-dial-${tone}`

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[280px] select-none" data-testid="timer-dial">
      <div
        className={`absolute inset-8 rounded-full blur-2xl ${colors.glow} ${setting ? 'opacity-40' : paused ? 'opacity-30' : 'timer-breathe'}`}
      />
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className={`relative block h-full w-full ${setting ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
        {...(setting
          ? {
              role: 'slider',
              tabIndex: 0,
              'aria-label': 'Timer length',
              'aria-valuemin': 1,
              'aria-valuemax': MAX_TIMER_MIN,
              'aria-valuenow': value,
              'aria-valuetext': lengthText(value),
              onPointerDown,
              onPointerMove,
              onPointerUp,
              onPointerCancel: onPointerUp,
              onKeyDown,
            }
          : { 'aria-hidden': true })}
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={colors.from} />
            <stop offset="1" stopColor={colors.to} />
          </linearGradient>
        </defs>

        <circle cx={C} cy={C} r={R} fill="none" strokeWidth={STROKE} className="stroke-zinc-200 dark:stroke-zinc-800" />
        {/* Hours already wound show as a full, fainter ring under the current one. */}
        {full > 0 && (
          <circle cx={C} cy={C} r={R} fill="none" strokeWidth={STROKE} stroke={`url(#${gradient})`} opacity={0.22 + 0.16 * full} />
        )}
        {part > 0.002 && (
          <circle
            cx={C}
            cy={C}
            r={R}
            fill="none"
            strokeWidth={STROKE}
            strokeLinecap="round"
            stroke={`url(#${gradient})`}
            strokeDasharray={`${LEN * part} ${LEN}`}
            transform={`rotate(-90 ${C} ${C})`}
            // Counting down, the ring drains smoothly between the one-second updates.
            style={setting ? undefined : { transition: 'stroke-dasharray 1s linear' }}
          />
        )}

        {TICKS.map((i) => {
          const major = i % 5 === 0
          const a = (i * 6 * Math.PI) / 180
          const r1 = R - STROKE / 2 - 7
          const r2 = r1 - (major ? 9 : 4)
          const lit = setting ? full > 0 || i / 60 <= part : i / 60 <= part
          return (
            <line
              key={i}
              x1={C + r1 * Math.sin(a)}
              y1={C - r1 * Math.cos(a)}
              x2={C + r2 * Math.sin(a)}
              y2={C - r2 * Math.cos(a)}
              strokeWidth={major ? 2 : 1.25}
              strokeLinecap="round"
              className={lit ? colors.lit : 'stroke-zinc-300 dark:stroke-zinc-700'}
            />
          )
        })}

        {setting && (
          <g transform={`translate(${C + R * Math.sin(knob)} ${C - R * Math.cos(knob)})`}>
            <circle
              r={13}
              className="fill-white dark:fill-zinc-100"
              stroke={colors.to}
              strokeWidth={3}
              style={{
                transform: dragging ? 'scale(1.25)' : 'scale(1)',
                transition: 'transform 0.15s ease-out',
                filter: 'drop-shadow(0 2px 4px rgb(0 0 0 / 0.3))',
              }}
              data-testid="timer-knob"
            />
          </g>
        )}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="pointer-events-auto flex w-[56%] flex-col items-center text-center">{children}</div>
      </div>
    </div>
  )
}
