import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { formatTime } from '../lib/dates'
import { assignColumns, clampStart, DAY, snap, SNAP } from '../lib/layout'
import { blockTask, live, useStore } from '../lib/store'
import type { Block } from '../lib/types'
import { useNowMinutes, useToday } from '../lib/ui'
import { BlockEditor, type BlockDraft } from './BlockEditor'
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
        onClick={(e) => {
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
        {Array.from({ length: 24 }, (_, h) => (
          <div
            key={h}
            data-hour={h}
            className="absolute right-0 left-0 border-t border-zinc-100 dark:border-zinc-800"
            style={{ top: px(h * 60), height: HOUR_H }}
          >
            <span className="pointer-events-none absolute -top-2 left-2 bg-white pr-1 text-[10px] text-zinc-400 tabular-nums dark:bg-zinc-900">
              {h > 0 ? formatTime(h * 60) : ''}
            </span>
          </div>
        ))}

        {dropAt !== null && (
          <div
            className="pointer-events-none absolute right-2 rounded-md border-2 border-dashed border-indigo-400 bg-indigo-500/10"
            style={{ top: px(dropAt), height: px(30), left: GUTTER }}
          />
        )}

        {shown.map((b) => {
          const task = b.task_id ? tasks[b.task_id] : undefined
          const area = task?.area_id ? areas[task.area_id] : undefined
          const color = area?.color ?? (task ? '#6366f1' : '#71717a')
          const { col, cols } = columns[b.id] ?? { col: 0, cols: 1 }
          const short = b.duration_min <= 30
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
              <div className={`flex gap-2 ${short ? 'items-center leading-none' : 'flex-col gap-0 pt-1'}`} style={short ? { height: '100%' } : undefined}>
                <span className={`truncate font-medium ${task?.done ? 'line-through' : ''}`}>
                  {task?.title ?? (b.label || 'Block')}
                </span>
                <span className="shrink-0 text-[10px] text-zinc-500 tabular-nums dark:text-zinc-400">
                  {formatTime(b.start_min)}–{formatTime(b.start_min + b.duration_min)}
                </span>
              </div>
              <div
                className="absolute right-0 bottom-0 left-0 h-2 cursor-ns-resize touch-none"
                onPointerDown={(e) => onPointerDown(e, b, 'resize')}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => setDrag(null)}
              />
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
