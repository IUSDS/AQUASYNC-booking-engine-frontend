import { useEffect, useState } from 'react'

const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Unsaved edits for a record that is edited across tabs — a yacht profile,
 * a tour type.
 *
 * Drafts live above the tabs, so moving between tabs never loses work; each
 * tab knows how to turn the stored record into form values (`draft`). A tab is
 * dirty when its draft differs from what the record would give today, so
 * saving — or someone else's change landing — clears it on its own. Leaving
 * the page with anything unsaved asks first.
 *
 * Mount the editor with `key={record.id}` so drafts never leak from one record
 * to the next.
 *
 * @template R
 * @param {R | undefined} record
 * @param {{ path: string, draft: (record: R) => unknown }[]} tabs
 * @param {string} current The open tab's path.
 */
export function useTabDrafts(record, tabs, current) {
  const [drafts, setDrafts] = useState(/** @type {Record<string, any>} */ ({}))
  const [errors, setErrors] = useState(/** @type {Record<string, string | null>} */ ({}))

  const dirtyTabs = new Set(
    record ? tabs.filter((t) => drafts[t.path] !== undefined && !same(drafts[t.path], t.draft(record))).map((t) => t.path) : [],
  )
  const anyDirty = dirtyTabs.size > 0

  useEffect(() => {
    if (!anyDirty) return
    const warn = (/** @type {BeforeUnloadEvent} */ e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [anyDirty])

  const tab = tabs.find((t) => t.path === current)
  return {
    /** The open tab's form values. */
    draft: tab && record ? (drafts[current] ?? tab.draft(record)) : undefined,
    setDraft: (/** @type {any} */ next) => {
      setDrafts((d) => ({ ...d, [current]: next }))
      setErrors((e) => ({ ...e, [current]: null }))
    },
    /** Throw away the open tab's edits. Also used after a successful save. */
    discard: () => {
      setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([key]) => key !== current)))
      setErrors((e) => ({ ...e, [current]: null }))
    },
    error: errors[current] ?? null,
    setError: (/** @type {string} */ message) => setErrors((e) => ({ ...e, [current]: message })),
    dirty: dirtyTabs.has(current),
    dirtyTabs,
  }
}
