import { Tabs } from '../../../ui/Tabs'

/**
 * Online booking's three screens, side by side: what guests can book
 * (items), how it's grouped for them (booking flows), and the code that puts
 * it on the operator's own website. Each is a nav item of its own too.
 *
 * @param {{ items?: number, flows?: number, className?: string }} props
 */
export function OnlineTabs({ items, flows, className }) {
  return (
    <Tabs
      label="Online booking"
      className={className}
      items={[
        { key: 'items', label: 'Items', to: '/items', end: true, count: items },
        { key: 'flows', label: 'Booking flows', to: '/flows', count: flows },
        { key: 'embeds', label: 'Book buttons & embeds', to: '/embeds', end: true },
      ]}
    />
  )
}
