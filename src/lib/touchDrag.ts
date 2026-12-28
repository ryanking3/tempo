/**
 * Drag and drop by touch. Browsers only run the drag-and-drop events for a
 * mouse (reliably), so this turns a press-and-hold on anything `draggable`
 * into the same `dragstart` / `dragover` / `drop` events, with a ghost of the
 * item following the finger. Every drop target written for the mouse then
 * works on a phone with no code of its own.
 */

/** How long a finger must rest before the drag starts; shorter and scrolling would trigger it. */
export const HOLD_MS = 350
/** Movement that means the finger is scrolling, not holding. */
const SLOP = 10

interface Session {
  source: HTMLElement
  data: DataTransfer
  ghost: HTMLElement
  over: Element | null
  dx: number
  dy: number
}

const fire = (target: Element, type: string, x: number, y: number, data: DataTransfer): boolean => {
  const event = new DragEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: data })
  target.dispatchEvent(event)
  return event.defaultPrevented
}

export function installTouchDrag(doc: Document = document): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let start: { x: number; y: number } | null = null
  let session: Session | null = null
  let touching = false

  const cancelHold = () => {
    clearTimeout(timer)
    timer = undefined
  }

  const end = () => {
    cancelHold()
    session?.ghost.remove()
    session = null
    start = null
    touching = false
  }

  const begin = (source: HTMLElement, x: number, y: number) => {
    const data = new DataTransfer()
    // The item's own dragstart handler fills in what is being dragged.
    fire(source, 'dragstart', x, y, data)
    if (!data.types.length) return
    const rect = source.getBoundingClientRect()
    const ghost = source.cloneNode(true) as HTMLElement
    Object.assign(ghost.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      margin: '0',
      opacity: '0.85',
      pointerEvents: 'none',
      zIndex: '100',
      borderRadius: '10px',
      boxShadow: '0 10px 30px rgb(0 0 0 / 0.3)',
      background: 'canvas',
    })
    ghost.removeAttribute('data-testid')
    ghost.setAttribute('aria-hidden', 'true')
    ghost.dataset.dragGhost = ''
    doc.body.appendChild(ghost)
    session = { source, data, ghost, over: null, dx: x - rect.left, dy: y - rect.top }
    navigator.vibrate?.(10)
  }

  const onStart = (e: TouchEvent) => {
    end()
    if (e.touches.length !== 1) return
    const source = (e.target as Element).closest<HTMLElement>('[draggable="true"]')
    if (!source) return
    const { clientX: x, clientY: y } = e.touches[0]
    touching = true
    start = { x, y }
    timer = setTimeout(() => begin(source, x, y), HOLD_MS)
  }

  const onMove = (e: TouchEvent) => {
    const touch = e.touches[0]
    if (!touch) return
    if (!session) {
      // Moving before the hold completes is a scroll.
      if (start && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > SLOP) cancelHold()
      return
    }
    // The drag owns the gesture now: do not scroll the page under it.
    e.preventDefault()
    const { clientX: x, clientY: y } = touch
    session.ghost.style.left = `${x - session.dx}px`
    session.ghost.style.top = `${y - session.dy}px`
    const over = doc.elementFromPoint(x, y)
    if (over !== session.over) {
      if (session.over) fire(session.over, 'dragleave', x, y, session.data)
      session.over = over
    }
    if (over) fire(over, 'dragover', x, y, session.data)
  }

  const onEnd = (e: TouchEvent) => {
    if (session) {
      const touch = e.changedTouches[0]
      const over = touch ? doc.elementFromPoint(touch.clientX, touch.clientY) : null
      if (over && touch) fire(over, 'drop', touch.clientX, touch.clientY, session.data)
      // Lifting the finger must not also count as a tap on what is underneath.
      e.preventDefault()
    }
    end()
  }

  // While a finger is down, the browser's own drag (where it has one) would duplicate ours.
  const onNativeDragStart = (e: DragEvent) => {
    if (e.isTrusted && touching) e.preventDefault()
  }
  // A long press otherwise opens the text-selection or link menu.
  const onContextMenu = (e: Event) => {
    if (touching) e.preventDefault()
  }

  doc.addEventListener('touchstart', onStart, { passive: true })
  doc.addEventListener('touchmove', onMove, { passive: false })
  doc.addEventListener('touchend', onEnd, { passive: false })
  doc.addEventListener('touchcancel', end)
  doc.addEventListener('dragstart', onNativeDragStart, true)
  doc.addEventListener('contextmenu', onContextMenu)
  return () => {
    end()
    doc.removeEventListener('touchstart', onStart)
    doc.removeEventListener('touchmove', onMove)
    doc.removeEventListener('touchend', onEnd)
    doc.removeEventListener('touchcancel', end)
    doc.removeEventListener('dragstart', onNativeDragStart, true)
    doc.removeEventListener('contextmenu', onContextMenu)
  }
}
