import { Tabs } from '../../../ui/Tabs'

/**
 * Fleet & yachts: the hulls, the dates they can't sail, and the setup behind
 * them — fleets, marinas, regions and categories. Maintenance lives here
 * rather than under Calendar because it is set per yacht; the calendar draws
 * it as an overlay (PRD §11.3 Screens 3, 5, 10).
 *
 * @param {{ openWindows: number, className?: string }} props
 */
export function FleetTabs({ openWindows, className }) {
  return (
    <Tabs
      label="Fleet sections"
      className={className}
      items={[
        { key: 'yachts', label: 'Yachts', to: '/fleet', end: true },
        { key: 'maintenance', label: 'Maintenance & blackouts', to: '/fleet/maintenance', count: openWindows },
        { key: 'setup', label: 'Fleet setup', to: '/fleet/setup' },
      ]}
    />
  )
}
