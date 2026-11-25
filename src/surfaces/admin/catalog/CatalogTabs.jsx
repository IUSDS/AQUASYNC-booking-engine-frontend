import { Tabs } from '../../../ui/Tabs'

/**
 * The catalog: what is sold (experiences), the extras it can be sold with
 * (add-ons) and where it is sold (offerings, the yacht × experience matrix).
 * Experiences and offerings are nav items of their own; this strip lets an
 * operator move between all three without the menu.
 *
 * @param {{ experiences: number, addons: number, offerings: number, className?: string }} props
 */
export function CatalogTabs({ experiences, addons, offerings, className }) {
  return (
    <Tabs
      label="Catalog"
      className={className}
      items={[
        { key: 'experiences', label: 'Experiences', to: '/experiences', end: true, count: experiences },
        { key: 'addons', label: 'Add-ons', to: '/add-ons', end: true, count: addons },
        { key: 'offerings', label: 'Offerings', to: '/offerings', end: true, count: offerings },
      ]}
    />
  )
}
