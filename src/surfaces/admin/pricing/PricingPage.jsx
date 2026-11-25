import { Navigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Tabs } from '../../../ui/Tabs'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { RateCardsView } from './rates/RateCardsView'
import { SeasonsView } from './seasons/SeasonsView'
import { FeesTaxesView } from './charges/FeesTaxesView'
import { DiscountsCreditsView } from './charges/DiscountsCreditsView'
import { PoliciesView } from './policies/PoliciesView'
import { loadState } from '../../../api/source'
import { ModuleLoad } from '../../../components/ModuleLoad'

/**
 * `modules` names the live modules a view's records load from, when
 * connected — its own first, then what it reads from them.
 *
 * @type {{ path: string, label: string, Component: (props: { state: any }) => import('react').ReactNode, modules?: [keyof typeof import('../../../api/source').LIVE_MODULES, string][] }[]}
 */
const VIEWS = [
  { path: '', label: 'Rate cards', Component: RateCardsView, modules: [['rateCards', 'Rate cards'], ['offerings', 'Offerings'], ['tourTypes', 'Tour types'], ['seasons', 'Seasons']] },
  { path: 'seasons', label: 'Seasons', Component: SeasonsView, modules: [['seasons', 'Seasons'], ['rateCards', 'Rate cards']] },
  { path: 'fees', label: 'Fees & taxes', Component: FeesTaxesView, modules: [['charges', 'Fees & taxes'], ['offerings', 'Offerings'], ['tourTypes', 'Tour types']] },
  { path: 'discounts', label: 'Discounts & credits', Component: DiscountsCreditsView, modules: [['discounts', 'Discounts'], ['tourTypes', 'Tour types']] },
  { path: 'policies', label: 'Policies', Component: PoliciesView, modules: [['policies', 'Policies']] },
]

/**
 * Pricing (PRD §11.3 Screens 14–17) — owner only.
 *
 * Five views of one question: what does a departure cost, and on what terms.
 * Each says, where it can be seen, that nothing here changes a booking
 * already made — those keep the price lines and terms they were sold with.
 */
export function PricingPage() {
  const { view = '' } = useParams()
  const state = useWorkspace()
  const current = VIEWS.find((v) => v.path === view)
  if (!current) return <Navigate to="/pricing" replace />
  const View = current.Component
  const loads = (current.modules ?? []).map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')

  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title="Pricing"
        sub="Seasons, rate cards, fees, taxes, discounts and the terms customers agree to. Preview any price before you publish — changes here apply to future sales only."
      />
      <Tabs
        label="Pricing sections"
        className="mb-6"
        items={VIEWS.map((v) => ({ key: v.path || 'rates', label: v.label, to: `/pricing${v.path ? `/${v.path}` : ''}`, end: true }))}
      />
      {waiting ? <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} /> : <View state={state} />}
    </>
  )
}
