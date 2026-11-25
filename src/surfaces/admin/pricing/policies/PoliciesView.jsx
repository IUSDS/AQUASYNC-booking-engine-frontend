import { Link, useSearchParams } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { Tabs } from '../../../../ui/Tabs'
import { formatDate } from '../../../../domain/time'
import { POLICY_KINDS, bookingsOnPolicy, describeCancellation, describeDeposit, describeRebooking, describeWeather, weatherFromTreatment } from '../../../../domain/policy'
import { policyReach } from '../../../../domain/pricingViews'
import { liveParams } from '../../../../lib/url'
import { canStore } from '../../../../api/source'
import { StatusBadge } from '../../../../components/StatusBadge'

const KIND_SUB = {
  cancellation: canStore('weatherPolicies')
    ? 'The refund ladder customers agree to, and when moving dates starts to cost.'
    : 'The refund ladder customers agree to, and what a weather cancellation gets.',
  deposit: 'What’s taken at booking, any instalments, and when the balance falls due.',
  weather: 'When the go / no-go call is made, who makes it, and what the guest is offered.',
}

/**
 * The policy library (PRD §11.3 Screen 17): every cancellation, deposit and
 * weather policy in plain language — never a tier table — with how far each
 * reaches: the tour types and offerings that sell under it, and the upcoming
 * bookings that agreed to it and keep their copy. Archived policies are
 * listed last: they stay on whatever already sells under them.
 *
 * Connected, there's no weather library — each cancellation policy carries
 * its weather terms — and the booking service keeps no publishing history.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState }} props
 */
export function PoliciesView({ state }) {
  const [params, setParams] = useSearchParams()
  const available = /** @type {(keyof typeof POLICY_KINDS)[]} */ (Object.keys(POLICY_KINDS)).filter((k) => k !== 'weather' || canStore('weatherPolicies'))
  const asked = params.get('kind')
  const filter = /** @type {keyof typeof POLICY_KINDS | 'all'} */ (asked && available.includes(/** @type {any} */ (asked)) ? asked : 'all')
  const kinds = filter === 'all' ? available : [filter]
  const versioned = canStore('policyHistory')

  return (
    <>
      <Notice className="mb-5" title={versioned ? 'Policies are versioned and copied onto bookings' : 'Policies are copied onto bookings'}>
        Each booking keeps the terms it was confirmed under, and its refund is always worked out from that copy. {versioned ? 'Publishing a new version' : 'Changing a policy'} changes future bookings
        only.
      </Notice>

      <Tabs
        label="Policy kinds"
        className="mb-5"
        value={filter}
        onChange={(k) => {
          setParams(
            () => {
              const next = liveParams()
              if (k === 'all') next.delete('kind')
              else next.set('kind', k)
              return next
            },
            { replace: true },
          )
        }}
        items={[{ key: 'all', label: 'All' }, ...available.map((key) => ({ key, label: POLICY_KINDS[key].label }))]}
      />

      {kinds.map((kind) => {
        // Archived ones last: they stay on whatever already sells under them.
        const list = [.../** @type {any[]} */ (state[/** @type {'cancellationPolicies'} */ (POLICY_KINDS[kind].collection)])].sort(
          (a, b) => Number(a.status === 'archived') - Number(b.status === 'archived'),
        )
        return (
          <Panel key={kind}>
            <PanelHead
              title={POLICY_KINDS[kind].plural}
              sub={KIND_SUB[kind]}
              action={
                <Button size="small" as={Link} to={`/pricing/policies/${kind}/new`}>
                  <Icon name="plus" size={15} />
                  New {POLICY_KINDS[kind].label.toLowerCase()} policy
                </Button>
              }
            />
            <ul className="grid grid-cols-3 gap-4 px-[25px] pb-6 max-[1200px]:grid-cols-2 max-[700px]:grid-cols-1 max-[600px]:px-4">
              {list.map((p) => {
                const reach = policyReach(state, kind, p.id)
                const agreed = bookingsOnPolicy(state, kind, p.id)
                const lines =
                  kind === 'cancellation'
                    ? [
                        ...describeCancellation(p),
                        ...(canStore('rebookTerms') ? [describeRebooking(p)] : []),
                        ...(canStore('weatherPolicies') ? [] : [describeWeather(weatherFromTreatment(p))]),
                      ]
                    : kind === 'deposit'
                      ? [describeDeposit(p)]
                      : [describeWeather(p)]
                return (
                  <li key={p.id} className="flex flex-col rounded-2xl border border-field-line bg-white/75 p-5">
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="font-display text-[17px] font-medium tracking-[-0.3px]">{p.name}</h3>
                      {p.status === 'archived' ? <StatusBadge status="Archived" /> : p.version && <span className="shrink-0 text-xs text-muted">v{p.version}</span>}
                    </div>
                    {(p.summary || p.displayText) && <p className="mt-1 text-xs text-muted">{p.summary || p.displayText}</p>}
                    <ul className="mt-3 grid gap-1.5 text-[13px] leading-relaxed text-ink-soft">
                      {lines.map((line) => (
                        <li key={line} className="flex gap-2">
                          <Icon name="check" size={14} className="mt-1 shrink-0 text-accent" />
                          {line}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-auto pt-4 text-xs text-muted">
                      {reach.experiences.length + reach.offerings.length
                        ? [
                            reach.experiences.length && `${reach.experiences.length} tour type${reach.experiences.length === 1 ? '' : 's'}`,
                            reach.offerings.length && `${reach.offerings.length} offering${reach.offerings.length === 1 ? '' : 's'}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : 'Not in use'}
                      {agreed.length ? ` · ${agreed.length} upcoming booking${agreed.length === 1 ? '' : 's'} agreed to it` : ''}
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-3 border-t border-line-soft/70 pt-3">
                      <span className="text-xs text-muted">
                        {versioned ? 'Published' : 'Saved'} {formatDate(p.publishedAt, state.workspace.timezone, 'medium')}
                      </span>
                      <Button size="small" as={Link} to={`/pricing/policies/${kind}/${p.id}`}>
                        Edit
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Panel>
        )
      })}
    </>
  )
}
