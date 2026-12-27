import { useEffect } from 'react'
import { useToast } from '../lib/undo'
import { Icon } from './Icon'

const VISIBLE_MS = 6000

/** One message at a time, with Undo when the action can be reversed. */
export function Toast() {
  const toast = useToast((s) => s.toast)
  const dismiss = useToast((s) => s.dismiss)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(dismiss, VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [toast, dismiss])

  if (!toast) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-40 flex justify-center px-4">
      <div
        role="status"
        className="pointer-events-auto flex max-w-full items-center gap-3 rounded-xl bg-zinc-900 py-2 pr-2 pl-4 text-sm text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900"
        data-testid="toast"
      >
        <span className="truncate">{toast.message}</span>
        {toast.undo && (
          <button
            className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 font-semibold text-indigo-300 hover:bg-white/10 dark:text-indigo-600 dark:hover:bg-black/10"
            onClick={() => {
              toast.undo?.()
              dismiss()
            }}
          >
            <Icon name="undo" size={14} />
            Undo
          </button>
        )}
        <button
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg opacity-70 hover:bg-white/10 hover:opacity-100 dark:hover:bg-black/10"
          onClick={dismiss}
          aria-label="Dismiss"
        >
          <Icon name="x" size={14} />
        </button>
      </div>
    </div>
  )
}
