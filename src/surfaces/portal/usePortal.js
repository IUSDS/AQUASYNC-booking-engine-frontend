import { useSyncExternalStore } from 'react'
import { getState, subscribe } from '../../api/store'
import { isErased } from '../../domain/customers'

/**
 * My Trips' view of the world: the workspace and the signed-in customer —
 * the whole workspace, not the console's fleet-scoped view.
 */
export function usePortal() {
  const state = useSyncExternalStore(subscribe, getState)
  const id = state.portalSession?.customerId
  const found = id ? state.customers.find((c) => c.id === id) : null
  const customer = found && !isErased(found) ? found : null
  return { state, customer }
}

/**
 * The tenant's branding as theme overrides (PRD §20): the platform tokens
 * take the company's colour, corners and font, so every shared component
 * renders in their brand without knowing it.
 *
 * @param {import('../../api/store').WorkspaceState['workspace']['branding']} b
 * @returns {import('react').CSSProperties}
 */
export function brandStyle(b) {
  const radius = b.buttonStyle === 'pill' ? '999px' : b.buttonStyle === 'square' ? '4px' : `${Math.min(b.radius, 16)}px`
  const font = b.font === 'Georgia' ? 'Georgia, "Times New Roman", serif' : `'${b.font}', ui-sans-serif, system-ui, Arial, sans-serif`
  return /** @type {import('react').CSSProperties} */ ({
    '--color-accent': b.primary,
    '--color-accent-strong': `color-mix(in srgb, ${b.primary} 80%, #000)`,
    '--color-accent-wash': `color-mix(in srgb, ${b.primary} 11%, #fff)`,
    '--radius-btn': radius,
    '--font-sans': font,
    '--font-display': font,
    fontFamily: font,
  })
}

/** The colour of a next-step hint, by how pressing it is. */
export const STEP_TONES = {
  critical: 'bg-status-critical-bg text-status-critical-fg',
  warning: 'bg-status-warning-bg text-status-warning-fg',
  info: 'bg-accent-wash text-accent',
  success: 'bg-status-default-bg text-status-default-fg',
}
