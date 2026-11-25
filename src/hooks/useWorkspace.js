import { useSyncExternalStore } from 'react'
import { getState, subscribe } from '../api/store'
import { scopedState } from '../domain/scope'

/**
 * The current workspace snapshot, as the signed-in person may see it: a
 * member of staff scoped to some fleets sees only those fleets' yachts and
 * what hangs off them (PRD §11.1). Re-renders the caller whenever any record
 * changes; derive what the screen needs with the selectors in `domain/`.
 */
export function useWorkspace() {
  return scopedState(useSyncExternalStore(subscribe, getState))
}
