import { useEffect, useState } from 'react'

const KEY = 'aquasync:dock-sunlight'

/** @returns {boolean} */
function remembered() {
  try {
    return localStorage.getItem(KEY) === 'on'
  } catch {
    return false
  }
}

/**
 * Sunlight mode (PRD §5.5): black-on-white, heavier rules and stronger status
 * colours for a tablet read in direct sun. The choice belongs to the device —
 * the dock tablet stays in it, the office laptop doesn't — so it's kept in
 * this browser rather than on anyone's profile. It applies to the whole
 * screen while a dock page is open, and comes off when you leave.
 */
export function useSunlight() {
  const [on, setOn] = useState(remembered)

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dock-sunlight', on)
    return () => root.classList.remove('dock-sunlight')
  }, [on])

  /** @param {boolean} next */
  const set = (next) => {
    setOn(next)
    try {
      localStorage.setItem(KEY, next ? 'on' : 'off')
    } catch {
      // Private browsing: the mode still works, it just isn't remembered.
    }
  }

  return /** @type {const} */ ([on, set])
}
