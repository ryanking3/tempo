import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { formatTime } from '../lib/dates'
import { assignColumns, clampStart, DAY, snap, SNAP } from '../lib/layout'
import { blockTask, live, toggleTask, useStore } from '../lib/store'
import type { Block } from '../lib/types'
import { useNowMinutes, useToday, type BlockDraft } from '../lib/ui'
import { undoable } from '../lib/undo'
import { BlockEditor } from './BlockEditor'
import { Icon } from './Icon'
import { TASK_DRAG_TYPE } from './TaskRow'

const HOUR_H = 52
const GUTTER = 44
const px = (min: number) => (min / 60) * HOUR_H

interface Drag {
  id: string
  mode: 'move' | 'resize'
  startY: number
  origStart: number
  origDur: number
  start: number
  dur: number
  moved: boolean
}

/** Day timeline. Blocks move and resize in 15-minute steps; tasks can be dropped on it. */
export function Timeline({ date, active = true }: { date: string; active?: boolean }) {
  const blocksTable = useStore((s) => s.data.blocks)
  const tasks = useStore((s) => s.data.tasks)
  const areas = useStore((s) => s.data.areas)
  const patch = useStore((s) => s.patch)
  const today = useToday()
  const now = useNowMinutes()
  const scroller = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [editing, setEditing] = useState<BlockDraft | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  /** A block being drawn by dragging on empty space: the minute pressed and the minute under the pointer. */
  const [draw, setDraw] = useState<{ anchor: number; end: number; startY: number; moved: boolean } | null>(null)
  const justDrew = useRef(false)

  const blocks = useMemo(
    () =>
      live(blocksTable).filter(
        // A block whose task was deleted elsewhere is hidden rather than shown blank.
        (b) => b.date === date && (!b.task_id || (tasks[b.task_id] && !tasks[b.task_id].deleted)),
      ),
    [blocksTable, tasks, date],
  )

  const shown = useMemo(
    () =>
      blocks.map((b) =>
        drag && drag.id === b.id ? { ...b, start_min: drag.start, duration_min: drag.dur } : b,
      ),
    [blocks, drag],
  )
  const columns = useMemo(() => assignColumns(shown), [shown])

  useEffect(() => {
    // A hidden timeline (the phone's List tab) cannot scroll, so wait until it is shown.
    if (!active) return
    const target = date === today ? now - 90 : 7 * 60
    scroller.current?.scrollTo({ top: Math.max(0, px(target)) })
    // Scroll once per day shown, not on every clock tick.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [date, active])

  const minuteAt = (clientY: number): number => {
    const rect = grid.current!.getBoundingClientRect()
    return ((clientY - rect.top) / HOUR_H) * 60
  }

  const onPointerDown = (e: PointerEvent, b: Block, mode: Drag['mode']) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({
      id: b.id,
      mode,
      startY: e.clientY,
      origStart: b.start_min,
      origDur: b.duration_min,
      start: b.start_min,
      dur: b.duration_min,
      moved: false,
    })
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!drag) return
    const dy = e.clientY - drag.startY
    const delta = snap((dy / HOUR_H) * 60)
    const moved = drag.moved || Math.abs(dy) > 4
    if (drag.mode === 'move') {
      setDrag({ ...drag, moved, start: clampStart(drag.origStart + delta, drag.origDur) })
    } else {
      const dur = Math.max(SNAP, Math.min(DAY - drag.origStart, drag.origDur + delta))
      setDrag({ ...drag, moved, dur })
    }
  }

  const onPointerUp = () => {
    if (!drag) return
    if (drag.moved) {
      if (drag.start !== drag.origStart || drag.dur !== drag.origDur) {
        patch('blocks', drag.id, { start_min: drag.start, duration_min: drag.dur })
      }
    } else if (drag.mode === 'move') {
      setEditing({ id: drag.id })
    }
    setDrag(null)
  }

  return (
    <div ref={scroller} className="card h-full overflow-y-auto" data-testid="timeline">
      <div
        ref={grid}
        className="relative"
        style={{ height: px(DAY) }}
        onPointerDown={(e) => {
          const onEmpty = e.target === e.currentTarget || Boolean((e.target as HTMLElement).dataset.hour)
          // Mouse only: on touch, a drag on empty space scrolls the day.
          if (!onEmpty || e.pointerType !== 'mouse' || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const anchor = snap(minuteAt(e.clientY))
          setDraw({ anchor, end: anchor, startY: e.clientY, moved: false })
        }}
        onPointerMove={(e) => {
          if (!draw) return
          const end = Math.max(0, Math.min(DAY, snap(minuteAt(e.clientY))))
          setDraw({ ...draw, end, moved: draw.moved || Math.abs(e.clientY - draw.startY) > 4 })
        }}
        onPointerUp={() => {
          if (!draw) return
          if (draw.moved) {
            const start = Math.min(draw.anchor, draw.end)
            const duration = Math.max(SNAP, Math.abs(draw.end - draw.anchor))
            setEditing({ date, start_min: clampStart(start, duration), duration_min: duration })
            // The click that follows this release must not open a second editor.
            justDrew.current = true
          }
          setDraw(null)
        }}
        onPointerCancel={() => setDraw(null)}
        onClick={(e) => {
          if (justDrew.current) {
            justDrew.current = false
            return
          }
          if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.hour) return
          const start = clampStart(Math.floor(minuteAt(e.clientY) / 30) * 30, 30)
          setEditing({ date, start_min: start, duration_min: 30 })
        }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(TASK_DRAG_TYPE)) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          setDropAt(clampStart(snap(minuteAt(e.clientY)), 30))
        }}
        onDragLeave={() => setDropAt(null)}
        onDrop={(e) => {
          const id = e.dataTransfer.getData(TASK_DRAG_TYPE)
          setDropAt(null)
          if (!id) return
          e.preventDefault()
          blockTask(id, date, clampStart(snap(minuteAt(e.clientY)), 30))
        }}
      >
        {date === today && (
          <div
            className="pointer-events-none absolute inset-x-0 top-0 bg-zinc-100/70 dark:bg-zinc-950/50"
            style={{ height: px(now) }}
          />
        )}
        {Array.from({ length: 24 }, (_, h) => (
          <div
            key={h}
            data-hour={h}
            className="absolute right-0 left-0"
            style={{ top: px(h * 60), height: HOUR_H }}
          >
            <span
              className="pointer-events-none absolute top-0 right-0 border-t border-zinc-200/80 dark:border-zinc-800"
              style={{ left: GUTTER - 4 }}
            />
            <span className="pointer-events-none absolute -top-2 left-2 text-[10px] text-zinc-400 tabular-nums">
              {h > 0 ? formatTime(h * 60) : ''}
            </span>
          </div>
        ))}

        {!shown.length && (
          <p
            className="pointer-events-none absolute right-3 text-center text-xs text-zinc-400"
            style={{ top: px((date === today ? Math.ceil(now / 60) * 60 : 9 * 60) + 20), left: GUTTER }}
          >
            Nothing here yet. Drag across a time to block it, or use the clock on a task.
          </p>
        )}

        {draw?.moved && (
          <div
            className="pointer-events-none absolute right-3 z-20 rounded-md border border-indigo-400 bg-indigo-500/20 px-2 pt-1 text-[10px] text-indigo-700 tabular-nums dark:text-indigo-200"
            style={{
              top: px(Math.min(draw.anchor, draw.end)),
              height: Math.max(px(Math.abs(draw.end - draw.anchor)), 4),
              left: GUTTER,
            }}
            data-testid="draw-ghost"
          >
            {formatTime(Math.min(draw.anchor, draw.end))}–{formatTime(Math.max(draw.anchor, draw.end))}
          </div>
        )}

        {dropAt !== null && (
          <div
            className="pointer-events-none absolute right-2 rounded-md border-2 border-dashed border-indigo-400 bg-indigo-500/10"
            style={{ top: px(dropAt), height: px(30), left: GUTTER }}
          />
        )}

        {shown.map((b) => {
          const task = b.task_id ? tasks[b.task_id] : undefined
          const area = task?.area_id ? areas[task.area_id] : undefined
          const color = area?.color ?? '#71717a'
          const { col, cols } = columns[b.id] ?? { col: 0, cols: 1 }
          // Under an hour there is room for one line only: title and time side by side.
          const short = b.duration_min < 60
          return (
            <div
              key={b.id}
              data-testid="block"
              className={`absolute cursor-grab touch-none overflow-hidden rounded-md border-l-4 px-2 text-xs select-none ${
                drag?.id === b.id ? 'z-20 shadow-lg' : 'z-10'
              } ${task?.done ? 'opacity-50' : ''}`}
              style={{
                top: px(b.start_min) + 1,
                height: Math.max(px(b.duration_min) - 2, 16),
                left: `calc(${GUTTER}px + (100% - ${GUTTER + 12}px) * ${col / cols})`,
                width: `calc((100% - ${GUTTER + 12}px) / ${cols} - 2px)`,
                borderColor: color,
                background: `color-mix(in srgb, ${color} 18%, transparent)`,
              }}
              onPointerDown={(e) => onPointerDown(e, b, 'move')}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => setDrag(null)}
            >
              <div className={`flex gap-1.5 ${short ? 'h-full items-center' : 'items-start pt-1'}`}>
                {task && b.duration_min >= 30 && (
                  <button
                    role="checkbox"
                    aria-checked={task.done}
                    aria-label={task.done ? `Reopen ${task.title}` : `Complete ${task.title}`}
                    className={`flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.5px] ${
                      task.done ? 'text-white' : 'text-transparent'
                    }`}
                    style={{ borderColor: color, background: task.done ? color : undefined }}
                    // Not a drag: keep the press from starting one.
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      task.done ? toggleTask(task.id) : undoable(`Completed “${task.title}”`, () => toggleTask(task.id))
                    }
                  >
                    <Icon name="check" size={10} />
                  </button>
                )}
                <div className={`min-w-0 flex-1 ${short ? 'flex items-center gap-2' : ''}`}>
                  <div className={`truncate font-medium ${task?.done ? 'line-through' : ''}`}>
                    {task?.title ?? (b.label || 'Block')}
                  </div>
                  <div className="shrink-0 text-[10px] text-zinc-500 tabular-nums dark:text-zinc-400">
                    {formatTime(b.start_min)}–{formatTime(b.start_min + b.duration_min)}
                  </div>
                </div>
              </div>
              <div
                className="absolute inset-x-0 bottom-0 flex h-2.5 cursor-ns-resize touch-none items-center justify-center"
                onPointerDown={(e) => onPointerDown(e, b, 'resize')}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => setDrag(null)}
              >
                {b.duration_min >= 45 && <span className="h-0.5 w-6 rounded-full bg-current opacity-25" />}
              </div>
            </div>
          )
        })}

        {date === today && (
          <div
            className="pointer-events-none absolute right-0 z-30 flex items-center"
            style={{ top: px(now) - 4, left: GUTTER - 6 }}
          >
            <span className="h-2 w-2 rounded-full bg-red-500" />
            <span className="h-px flex-1 bg-red-500" />
          </div>
        )}
      </div>

      {editing && <BlockEditor draft={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
