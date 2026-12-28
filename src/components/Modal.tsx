import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** Drop the title bar (the title still names the dialog) and float the close button. */
  compact?: boolean
}

/** Centered dialog on desktop, bottom sheet on a phone. */
export function Modal({ title, onClose, children, footer, compact }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // With dialogs stacked, Escape closes only the one on top.
      const open = document.querySelectorAll('[role="dialog"]')
      if (open[open.length - 1] === ref.current) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center md:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-xl md:max-w-lg md:rounded-2xl dark:border dark:border-zinc-800 dark:bg-zinc-900"
      >
        {compact ? (
          <button
            className="btn btn-ghost absolute top-2 right-2 z-10 h-8 w-8 px-0 text-zinc-500"
            onClick={onClose}
            aria-label="Close"
          >
            <Icon name="x" size={16} />
          </button>
        ) : (
          <div className="flex items-center justify-between border-b border-zinc-200 py-2 pr-2 pl-4 dark:border-zinc-800">
            <h2 className="text-sm font-semibold">{title}</h2>
            <button className="btn btn-ghost h-8 w-8 px-0 text-zinc-500" onClick={onClose} aria-label="Close">
              <Icon name="x" size={16} />
            </button>
          </div>
        )}
        <div className={`flex-1 overflow-y-auto px-4 py-4 ${compact ? 'pr-11' : ''}`}>{children}</div>
        {footer && (
          <div
            className="flex items-center gap-2 border-t border-zinc-200 px-4 py-3 dark:border-zinc-800"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
