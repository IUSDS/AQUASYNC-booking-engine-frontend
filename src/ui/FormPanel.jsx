import { Panel, PanelBody, PanelHead } from './Panel'
import { Button } from './Button'
import { Notice } from './Notice'
import { cx } from '../lib/cx'

/**
 * A panel that is a form: title, fields, and a save bar that only wakes up
 * when something has changed — then follows the viewport, so Save is never a
 * scroll away.
 *
 * While a save is under way (`busy`), Save waits and says so.
 *
 * When the viewer can't edit, the fields become a disabled fieldset — the
 * facts stay readable, the save bar disappears, and a line says who can
 * change them.
 *
 * @param {{
 *   title: string,
 *   sub?: import('react').ReactNode,
 *   canEdit: boolean,
 *   readOnlyNote?: import('react').ReactNode,
 *   dirty: boolean,
 *   error: string | null,
 *   saveLabel: string,
 *   busy?: boolean,
 *   onSave: () => void,
 *   onDiscard: () => void,
 *   children: import('react').ReactNode,
 * }} props
 */
export function FormPanel({ title, sub, canEdit, readOnlyNote, dirty, error, saveLabel, busy = false, onSave, onDiscard, children }) {
  return (
    <Panel>
      <PanelHead title={title} sub={sub} />
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (canEdit && dirty && !busy) onSave()
        }}
        noValidate
      >
        <PanelBody className="max-[600px]:px-4">
          {!canEdit && readOnlyNote && <Notice className="mb-5">{readOnlyNote}</Notice>}
          <fieldset disabled={!canEdit} className="m-0 grid min-w-0 gap-6 border-0 p-0">
            {children}
          </fieldset>
        </PanelBody>

        {canEdit && (
          <div
            className={cx(
              'border-t border-line-soft/70 bg-[#f8fafd]/95 px-[25px] py-4 max-[600px]:px-4',
              // Only follow the viewport while there is something to save.
              (dirty || error) && 'sticky bottom-0 z-10 backdrop-blur',
            )}
          >
            {error && <Notice tone="critical" className="mb-3">{error}</Notice>}
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <p className="mr-auto text-xs text-muted" aria-live="polite">
                {busy ? 'Saving…' : dirty ? 'Unsaved changes' : 'All changes saved'}
              </p>
              {dirty && (
                <Button onClick={onDiscard} disabled={busy}>
                  Discard
                </Button>
              )}
              <Button variant="primary" type="submit" disabled={!dirty || busy}>
                {busy ? 'Saving…' : saveLabel}
              </Button>
            </div>
          </div>
        )}
      </form>
    </Panel>
  )
}

/**
 * A titled group of fields inside a form ("Dimensions", "Capacity & safety").
 *
 * @param {{ title: string, sub?: string, children: import('react').ReactNode, className?: string }} props
 */
export function FieldGroup({ title, sub, children, className }) {
  return (
    <section className={className}>
      <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">{title}</h3>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      <div className="mt-3 grid grid-cols-3 gap-4 max-[1100px]:grid-cols-2 max-[600px]:grid-cols-1">{children}</div>
    </section>
  )
}
