import { createContext, useContext } from 'react'

/** @type {import('react').Context<any>} */
export const PreviewContext = createContext(null)

/** `{ db, act, reset, labels, setLabels, compare, open }`: the sample records, the one way to change them, and what the preview bar switches on. */
export const usePreview = () => useContext(PreviewContext)
