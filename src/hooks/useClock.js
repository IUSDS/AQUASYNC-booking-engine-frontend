import { useEffect, useState } from 'react'
import { clockNow } from '../api/store'

/**
 * The workspace clock, re-read on an interval — for the few things on screen
 * that change with time rather than with data, like a hold counting down.
 *
 * Kept in state rather than read during render, so the component is pure and
 * the React Compiler can't cache a stale time.
 *
 * @param {number} [intervalMs]
 */
export function useClock(intervalMs = 15000) {
  const [now, setNow] = useState(clockNow)
  useEffect(() => {
    const timer = setInterval(() => setNow(clockNow()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}
