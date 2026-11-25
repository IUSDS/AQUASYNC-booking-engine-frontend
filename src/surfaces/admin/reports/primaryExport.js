import { createContext, useContext, useEffect } from 'react'

/**
 * The header's "Export CSV" exports the open tab's main table, and its "Save
 * view" saves the open view's main report. The tab knows what those are and
 * leaves them here; the header uses them when pressed. Held outside React
 * state, so naming them never re-renders the page.
 *
 * @typedef {{ report: string, parameters: Record<string, unknown> }} SaveTarget
 */
export function exportSlot() {
  /** @type {(() => void) | null} */
  let held = null
  /** @type {SaveTarget | null} */
  let aimed = null
  return {
    /** @param {(() => void) | null} run */
    set: (run) => {
      held = run
    },
    /** @param {(() => void) | null} run */
    clear: (run) => {
      if (held === run) held = null
    },
    /** Runs it; false if the tab has nothing to export yet. */
    run: () => {
      if (!held) return false
      held()
      return true
    },
    /** @param {SaveTarget} t */
    aim: (t) => {
      aimed = t
    },
    /** @param {SaveTarget} t */
    unaim: (t) => {
      if (aimed === t) aimed = null
    },
    /** The report "Save view" keeps, and the parameters it was asked with. */
    target: () => aimed,
  }
}

export const PrimaryExport = createContext(exportSlot())

/** @param {(() => void) | null} run */
export function usePrimaryExport(run) {
  const slot = useContext(PrimaryExport)
  useEffect(() => {
    slot.set(run)
    return () => slot.clear(run)
  }, [slot, run])
}

/**
 * Name the view's main report for "Save view": the service's report name and
 * the parameters the view asks it with.
 *
 * @param {string} report
 * @param {Record<string, unknown>} parameters
 */
export function usePrimaryReport(report, parameters) {
  const slot = useContext(PrimaryExport)
  const key = JSON.stringify(parameters)
  useEffect(() => {
    const t = { report, parameters: JSON.parse(key) }
    slot.aim(t)
    return () => slot.unaim(t)
  }, [slot, report, key])
}
