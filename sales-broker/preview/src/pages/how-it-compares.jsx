import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../../src/ui/Panel'
import { cx } from '../../../../src/lib/cx'
import { chipText, claimOf, FEATURES, KINDS, PRODUCTS, STATES } from '../lib/compare'
import { usePreview } from '../lib/context'
import { Source } from '../compare'
import { Switcher } from '../parts'

const MARK = { yes: 'bg-deep', part: 'border-[1.5px] border-deep bg-linear-to-r from-deep from-50% to-transparent to-50%', no: 'border-[1.5px] border-[#a9b6c8]', unknown: 'border-[1.5px] border-dashed border-[#a9b6c8]' }
const count = (/** @type {string} */ kind) => FEATURES.filter((f) => f.kind === kind).length

/** Every feature against every product we read about. A row opens the feature itself, with its comparison beside it. */
export function HowItCompares() {
  const { setCompare, setOpen } = usePreview()
  const navigate = useNavigate()
  const [kind, setKind] = useState('all')
  const rows = FEATURES.filter((f) => kind === 'all' || f.kind === kind)
  const show = (/** @type {any} */ f) => {
    setCompare(true)
    setOpen({ id: f.id, on: f.to })
    navigate(f.to)
  }
  return (
    <>
      <PageHeader title="How it compares" sub={`Where our ${FEATURES.length} main features come from, set against eight products brokers can buy today. Choose a feature to see it in the console with its comparison beside it.`} />

      <ul className="mb-6 grid grid-cols-4 gap-x-8 gap-y-5 max-[1000px]:grid-cols-2 max-[600px]:grid-cols-1">
        {Object.entries(KINDS).map(([k, { name, text }]) => (
          <li key={k} className={cx('border-t-2 pt-3', k === 'lead' ? 'border-accent' : 'border-[#c3cfdf]')}>
            <h2 className="font-display text-[17px] font-[550] tracking-[-0.3px]">{count(k)} {{ lead: 'stand out', built: 'built on others', same: 'market standard', behind: 'where others lead' }[k]}</h2>
            <p className="mt-1 text-[13px] leading-snug text-ink-soft">{text}.</p>
            <span className="sr-only">{name}</span>
          </li>
        ))}
      </ul>

      <Panel>
        <PanelHead title="Feature by feature" sub="“Not described” means we looked and didn’t see it. It doesn’t prove the product can’t do it." />
        <div className="overflow-x-auto px-[25px] py-4 max-[600px]:px-4"><Switcher label="Show" value={kind} onChange={setKind} options={[['all', 'All'], ...Object.entries(KINDS).map(([k, { name }]) => [k, name])]} /></div>
        <div role="region" aria-label="Feature comparison" tabIndex={0} className="thin-scroll relative overflow-x-auto focus-visible:outline-offset-[-3px]">
          <table className="w-full min-w-[1240px] border-collapse text-left">
            <thead>
              <tr className="border-y border-line-soft/60 bg-[#edf2f7] text-[13px]">
                <th scope="col" className="sticky left-0 z-10 w-[270px] bg-[#edf2f7] py-3 pr-4 pl-[25px] font-semibold max-[600px]:w-[180px] max-[600px]:pl-4">Feature</th>
                <th scope="col" className="px-3 py-3 font-semibold whitespace-nowrap">Our console</th>
                {PRODUCTS.map((p) => <th key={p.key} scope="col" className="px-3 py-3 font-semibold whitespace-nowrap">{p.name}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft/60">
              {rows.map((f) => (
                <tr key={f.id} className="group">
                  <th scope="row" className="sticky left-0 z-10 bg-[#fafbfd] py-3 pr-4 pl-[25px] font-normal group-hover:bg-[#eef3fb] max-[600px]:pl-4">
                    <button type="button" onClick={() => show(f)} className="block text-left text-[15px] leading-snug font-medium text-accent-strong hover:underline">{f.name}</button>
                    <span className="text-[13px] text-muted">{chipText(f)}</span>
                  </th>
                  <td className="px-3 py-3 text-[13px] font-medium whitespace-nowrap group-hover:bg-[#eef3fb]">Release {f.release}</td>
                  {PRODUCTS.map((p) => {
                    const { state } = claimOf(f, p)
                    return (
                      <td key={p.key} className={cx('px-3 py-3 text-[13px] whitespace-nowrap group-hover:bg-[#eef3fb]', state === 'yes' ? 'font-medium' : state === 'part' ? 'text-ink-soft' : 'text-muted')}>
                        <span className="flex items-center gap-2"><span aria-hidden="true" className={cx('size-2.5 shrink-0 rounded-full', MARK[state])} />{STATES[state]}</span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <PanelHead title="The products, and what we took from each" sub="Prices are from their public pages in December 2026" />
        <ul className="divide-y divide-line-soft/60">
          {PRODUCTS.map((p) => (
            <li key={p.key} className="grid grid-cols-[150px_1fr_1fr_1.2fr] gap-x-6 gap-y-1 px-[25px] py-4 text-[14px] leading-snug max-[1000px]:grid-cols-1 max-[600px]:px-4">
              <span className="text-[15px]"><Source p={p} /></span>
              <span>{p.what}</span>
              <span className="text-muted">{p.price === 'Not noted' ? 'Price not noted' : p.price}</span>
              <span className="text-ink-soft">{p.took}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel>
        <PanelHead title="How sure we are" />
        <PanelBody><p className="max-w-3xl text-[15px] leading-relaxed text-ink-soft">This all comes from public web pages. We had no logins or demos, so some screens may do more, or less, than their pages say. YachtOne, YachtFlow, Yatzo Pro, Keelson and Yachtvara were read closely. Seaventis, SupaSailing and YATCO BOSS were read more lightly, which is why some of their cells say “Not checked”. Before using any of this in sales material, see the products themselves, starting with Seaventis.</p></PanelBody>
      </Panel>
    </>
  )
}
