import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

/**
 * What a list shows when there is nothing in it: what belongs here and how to
 * put something in. `compact` is for an empty part of a fuller screen.
 */
export function Empty({
  icon,
  title,
  children,
  action,
  compact,
  testId,
}: {
  icon: IconName
  title: string
  /** One or two sentences on what goes here. */
  children?: ReactNode
  /** Buttons that fix the emptiness. */
  action?: ReactNode
  compact?: boolean
  testId?: string
}) {
  return (
    <div
      data-testid={testId}
      className={`empty-in flex flex-col items-center rounded-xl border border-dashed border-zinc-200 text-center dark:border-zinc-800 ${
        compact ? 'px-4 py-5' : 'px-6 py-10'
      }`}
    >
      <span
        className={`flex items-center justify-center rounded-full bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10 dark:text-indigo-300 ${
          compact ? 'h-9 w-9' : 'h-12 w-12'
        }`}
      >
        <Icon name={icon} size={compact ? 17 : 22} />
      </span>
      <p className={`font-medium text-zinc-800 dark:text-zinc-100 ${compact ? 'mt-2 text-sm' : 'mt-3'}`}>{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-pretty text-zinc-500">{children}</div>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}
