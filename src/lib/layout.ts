export const SNAP = 15
export const DAY = 1440

export interface Span {
  id: string
  start_min: number
  duration_min: number
}

export const snap = (min: number): number => Math.round(min / SNAP) * SNAP

export const clampStart = (start: number, duration: number): number =>
  Math.max(0, Math.min(DAY - duration, start))

const overlaps = (a: Span, b: Span) =>
  a.start_min < b.start_min + b.duration_min && b.start_min < a.start_min + a.duration_min

/**
 * Side-by-side columns for overlapping blocks. Returns, per block id, its
 * column index and how many columns its overlap cluster uses.
 */
export function assignColumns(spans: Span[]): Record<string, { col: number; cols: number }> {
  const sorted = [...spans].sort(
    (a, b) => a.start_min - b.start_min || b.duration_min - a.duration_min || a.id.localeCompare(b.id),
  )
  const out: Record<string, { col: number; cols: number }> = {}
  let cluster: Span[] = []
  let clusterEnd = -1
  let colEnds: number[] = []

  const flush = () => {
    for (const s of cluster) out[s.id].cols = colEnds.length
    cluster = []
    colEnds = []
  }

  for (const s of sorted) {
    if (cluster.length && s.start_min >= clusterEnd) flush()
    let col = colEnds.findIndex((end) => end <= s.start_min)
    if (col === -1) {
      col = colEnds.length
      colEnds.push(0)
    }
    colEnds[col] = s.start_min + s.duration_min
    out[s.id] = { col, cols: 1 }
    cluster.push(s)
    clusterEnd = Math.max(clusterEnd, s.start_min + s.duration_min)
  }
  flush()
  return out
}

/** Earliest snapped start at or after `from` where `duration` fits without overlap. */
export function nextFreeSlot(spans: Span[], from: number, duration: number): number {
  let start = Math.ceil(from / SNAP) * SNAP
  const sorted = [...spans].sort((a, b) => a.start_min - b.start_min)
  let moved = true
  while (moved) {
    moved = false
    for (const s of sorted) {
      if (overlaps({ id: '', start_min: start, duration_min: duration }, s)) {
        start = Math.ceil((s.start_min + s.duration_min) / SNAP) * SNAP
        moved = true
      }
    }
  }
  return clampStart(start, duration)
}
