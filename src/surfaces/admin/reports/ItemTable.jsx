import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { $, num } from './format'

/**
 * The by-item reports' table: one row per (bucket, item), the figures the
 * service was asked for, and the summary as a totals row on top.
 *
 * @param {{
 *   label: string,
 *   data: { columns: string[], currency: string | null, summary: Record<string, number>, items: any[], group_by: string },
 *   labels: Record<string, string>,
 *   bucketHead: string,
 * }} props
 */
export function ItemTable({ label, data, labels, bucketHead }) {
  // A shortened answer may leave the column list out: the summary's keys are the columns then.
  const cols = data.columns ?? Object.keys(data.summary ?? {})
  const cell = (/** @type {string} */ c, /** @type {number | null | undefined} */ v) => (c.endsWith('_cents') ? $(v, data.currency, true) : num(v))
  if (!data.items.length) return <p className="px-[25px] py-10 text-center text-[13px] text-muted">No bookings in these dates.</p>
  return (
    <Table label={label}>
      <thead>
        <tr>
          <Th>{bucketHead}</Th>
          <Th>Item</Th>
          {cols.map((c) => (
            <Th key={c} align="right">
              {labels[c] ?? c}
            </Th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className="bg-[#f4f7fc]">
          <Td className="font-semibold">Totals</Td>
          <Td className="text-muted">{num(new Set(data.items.map((i) => i.offering_id ?? i.item)).size)} items</Td>
          {cols.map((c) => (
            <Td key={c} align="right" className="font-semibold tabular-nums">
              {cell(c, data.summary[c])}
            </Td>
          ))}
        </tr>
        {data.items.map((i) => (
          <tr key={`${i.bucket}-${i.offering_id ?? i.item}`}>
            <Td className="whitespace-nowrap">{i.label ?? <span className="text-muted">None</span>}</Td>
            <Td className="min-w-[190px]">
              {i.yacht_name ?? String(i.item ?? '').split(' | ')[0]}
              <CellSub>{i.tour_type_name ?? String(i.item ?? '').split(' | ')[1] ?? ''}</CellSub>
            </Td>
            {cols.map((c) => (
              <Td key={c} align="right" className="tabular-nums">
                {cell(c, i[c])}
              </Td>
            ))}
          </tr>
        ))}
      </tbody>
    </Table>
  )
}
