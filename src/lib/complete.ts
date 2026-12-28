import { addReviews, sessionOf, toggleTask, useStore } from './store'
import { undoable } from './undo'

/** Schedules a session's spaced reviews and says how many, with Undo. */
function offerReviews(id: string): void {
  let added = 0
  undoable(
    () => (added ? `Added ${added} review${added === 1 ? '' : 's'}` : 'No days left for a review before the exam'),
    () => {
      added = addReviews(id)
    },
  )
}

/**
 * Completes a task with Undo. In study mode, finishing a study session also
 * offers to schedule its spaced reviews.
 */
export function completeTask(id: string): void {
  const { data, settings } = useStore.getState()
  const task = data.tasks[id]
  if (!task) return
  const offer = settings.studyMode && sessionOf(id) !== null
  undoable(
    // Short when the toast also carries the offer, so both fit on a phone.
    offer ? 'Session done' : `Completed “${task.title}”`,
    () => toggleTask(id),
    offer ? { label: 'Add reviews', run: () => offerReviews(id) } : undefined,
  )
}
