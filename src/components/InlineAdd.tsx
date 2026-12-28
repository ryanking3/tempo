import { useState } from 'react'
import { Icon } from './Icon'

/**
 * A quiet "add" line: looks like a text link until focused, so a list of them
 * does not read as a form. Enter adds and keeps the line ready for the next.
 */
export function InlineAdd({
  placeholder,
  label,
  onAdd,
}: {
  placeholder: string
  /** Accessible name when the visible placeholder is too short to say what is added to. */
  label?: string
  onAdd: (value: string) => void
}) {
  const [value, setValue] = useState('')
  return (
    <form
      className="group flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-400 focus-within:bg-zinc-100 focus-within:text-zinc-600 hover:text-zinc-600 dark:focus-within:bg-zinc-800/60 dark:focus-within:text-zinc-300 dark:hover:text-zinc-300"
      onSubmit={(e) => {
        e.preventDefault()
        if (!value.trim()) return
        onAdd(value.trim())
        setValue('')
      }}
    >
      <Icon name="plus" size={16} />
      <input
        className="w-full bg-transparent text-zinc-900 outline-none placeholder:text-current focus-visible:outline-none dark:text-zinc-100"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
      />
    </form>
  )
}
