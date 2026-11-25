import { createContext, useContext } from 'react'

/**
 * The page's filter writer, for parts deep in a report that change a filter
 * themselves — the currency prompt, when a window holds two currencies.
 *
 * @type {import('react').Context<{ update: (patch: Record<string, string>) => void }>}
 */
export const ReportFilters = createContext({ update: () => {} })

export const useReportFilters = () => useContext(ReportFilters)
