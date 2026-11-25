import { Icon } from '../../../../ui/Icon'

/**
 * The three figures that answer "what does today look like?" before any
 * scrolling happens.
 *
 * Counts are zero-padded to two digits so the row keeps its rhythm whether the
 * operator runs four trips or forty.
 *
 * @param {{
 *   items: { icon: import('../../../../ui/Icon').IconName, value: string, label: string }[],
 * }} props
 */
export function SummaryNumbers({ items }) {
  return (
    <div className="flex justify-between gap-7 max-[1250px]:gap-[17px] max-[920px]:justify-start max-[920px]:gap-12 max-[600px]:justify-between max-[600px]:gap-[15px]">
      {items.map((item) => (
        <div
          key={item.label}
          className="grid grid-cols-[26px_auto] items-center gap-x-[9px] max-[600px]:gap-x-1.5"
        >
          <Icon
            name={item.icon}
            size={24}
            className="rounded-[7px] bg-[#cbd9ed]/47 p-[3px] max-[600px]:size-5"
          />
          <strong className="font-display text-[47px] leading-none font-normal tracking-[-2px] max-[1250px]:text-[38px] max-[600px]:text-[37px]">
            {item.value}
          </strong>
          <small className="col-span-full mt-2.5 text-xs text-[#63728a] max-[600px]:text-[11px]">
            {item.label}
          </small>
        </div>
      ))}
    </div>
  )
}
