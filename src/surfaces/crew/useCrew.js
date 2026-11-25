import { useSyncExternalStore } from 'react'
import { getState, subscribe } from '../../api/store'

/** @param {() => void} notify */
function subscribeOnline(notify) {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

/**
 * The crew app's view of the world: the workspace, the signed-in crew member
 * and whether this device has signal — the browser's own reading, or the
 * "no signal" switch on the profile page.
 *
 * The whole workspace, not the console's fleet-scoped view: a captain sees
 * their own trips whoever last used the console on this device.
 */
export function useCrew() {
  const state = useSyncExternalStore(subscribe, getState)
  const browserOnline = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)
  const person = state.crewSession ? (state.crew.find((c) => c.id === state.crewSession?.crewId) ?? null) : null
  const online = browserOnline && !state.crewDevice.offline
  const queue = person ? state.crewQueue.filter((q) => q.crewId === person.id) : []
  return { state, person, online, queue }
}
