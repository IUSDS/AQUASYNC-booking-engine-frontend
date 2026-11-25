import { Notice } from './Notice'
import { Button } from './Button'

/**
 * "Someone else changed this" (PRD §23.3): shown in an editor when the record
 * it opened has been saved by someone else since. It says who and when, that
 * nothing typed here has been saved, and offers to load their version — the
 * save button stays refused until the editor is looking at the latest.
 *
 * @param {{
 *   thing: string,
 *   change: { actor: string, when: string } | null,
 *   you: string,
 *   dirty: boolean,
 *   onLoad: () => void,
 *   className?: string,
 * }} props
 */
export function StaleNotice({ thing, change, you, dirty, onLoad, className }) {
  const who = !change ? 'Someone else' : change.actor === you ? 'You (in another tab)' : change.actor
  return (
    <Notice
      tone="warning"
      className={className}
      title={`${who} changed this ${thing} after you opened it`}
      action={
        <Button size="small" onClick={onLoad}>
          Load the latest
        </Button>
      }
    >
      {change ? `Saved ${change.when}. ` : ''}
      {dirty
        ? 'Your edits here aren’t saved. Load the latest to see what changed, then make them again — saving now would overwrite their work, so it’s blocked.'
        : 'Load the latest to see what changed.'}
    </Notice>
  )
}
