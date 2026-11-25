import * as api from '../../../api/reports'
import { useReport } from './useReport'

/** @param {'bookings' | 'sales'} kind */
export function useItemColumns(kind) {
  const report = useReport(kind === 'sales' ? api.salesByItemColumns : api.bookingsByItemColumns, {})
  const list = /** @type {{ value: string, label: string }[]} */ (/** @type {any} */ (report.data)?.columns ?? [])
  return { list, labels: Object.fromEntries(list.map((c) => [c.value, c.label])), report }
}

/**
 * Each item's figure over the whole window, for the chart: billed for
 * bookings, collected for sales.
 *
 * @param {any[]} items
 * @param {(i: any) => number} value
 */
export function perItem(items, value) {
  /** @type {Map<string, { key: string, name: string, yacht: string, tour: string, value: number }>} */
  const m = new Map()
  for (const i of items) {
    const id = i.offering_id ?? i.item
    const x = m.get(id) ?? { key: id, name: i.item, yacht: i.yacht_name ?? String(i.item ?? '').split(' | ')[0], tour: i.tour_type_name ?? String(i.item ?? '').split(' | ')[1] ?? '', value: 0 }
    x.value += value(i)
    m.set(id, x)
  }
  return [...m.values()].sort((a, b) => b.value - a.value)
}

