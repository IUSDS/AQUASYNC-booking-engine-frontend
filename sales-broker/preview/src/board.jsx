import { useState } from 'react'
import { cx } from '../../../src/lib/cx'

/**
 * Columns of cards. Drag a card, or use the "Move" menu on it: the menu works
 * with a keyboard and on a phone.
 *
 * @param {{ stages: string[][], items: any[], card: (x: any) => import('react').ReactNode, name: (x: any) => string, onMove: (id: string, to: string) => void, locked?: (x: any) => boolean }} props
 */
export function Board({ stages, items, card, name, onMove, locked = () => false }) {
  const [over, setOver] = useState('')
  return (
    <div className="thin-scroll -mx-2 overflow-x-auto px-2 pb-3" tabIndex={0} role="region" aria-label="Board">
      <div className="grid min-w-[1080px] gap-3" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
        {stages.map(([key, title]) => {
          const here = items.filter((x) => x.stage === key)
          return (
            <section key={key} aria-label={title} onDragOver={(e) => { e.preventDefault(); setOver(key) }} onDragLeave={() => setOver('')} onDrop={(e) => { setOver(''); const id = e.dataTransfer.getData('text/plain'); if (items.some((x) => x.id === id && x.stage !== key && !locked(x))) onMove(id, key) }} className={cx('min-h-[420px] rounded-3xl bg-white/45 p-3', over === key && 'dropping')}>
              <h2 className="flex items-baseline justify-between px-2 pt-1 pb-3 text-sm font-medium">{title}<span className="text-[13px] font-normal text-muted tabular-nums">{here.length}</span></h2>
              <ul className="grid gap-2.5">
                {here.map((x) => (
                  <li key={x.id} draggable={!locked(x)} onDragStart={(e) => e.dataTransfer.setData('text/plain', x.id)} className={cx('lift rounded-2xl bg-white p-4', !locked(x) && 'cursor-grab')}>
                    {card(x)}
                    {!locked(x) && (
                      <select aria-label={`Move ${name(x)}`} value={key} onChange={(e) => onMove(x.id, e.target.value)} className="mt-3 w-full rounded-lg border border-line bg-[#f7f9fc] px-2.5 py-1.5 text-xs text-ink-soft">
                        {stages.map(([k, t]) => <option key={k} value={k}>{k === key ? `In ${t}` : `Move to ${t}`}</option>)}
                      </select>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
