import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { StatStrip } from '../../../../ui/StatStrip'
import { EmptyState } from '../../../../ui/EmptyState'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { useToast } from '../../../../hooks/useToast'
import { lookup } from '../../../../domain/bookings'
import { priceLabel } from '../../../../domain/experiences'
import { formatCalendarDate } from '../../../../domain/time'
import { CARD_STATUS, apiPricing, cardInForce, cardLabel, validityLabel } from '../../../../domain/rates'
import { cardRows } from '../../../../domain/pricingViews'
import { SpecificityLadder } from './SpecificityLadder'
import { CostPreview } from './CostPreview'
import { NewCardDialog } from './NewCardDialog'

/**
 * Rate cards (PRD §11.3 Screen 15) — the list. Tour-type cards first, since
 * they price most of the catalog; then cards an offering has of its own; then
 * the offerings no card prices today, so a gap is visible rather than quiet.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState }} props
 */
export function RateCardsView({ state }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [creating, setCreating] = useState(/** @type {{ scope?: import('../../../../domain/rates').CardScope } | null} */ (null))
  const today = state.workspace.today
  const rows = useMemo(() => cardRows(state), [state])
  const l = lookup(state)
  const selling = l.offeringList.filter((o) => o.status === 'active')
  const uncovered = selling.filter((o) => !cardInForce(state.rateCards, o, today))
  const inForce = rows.filter((r) => r.upcoming === 'now')
  const drafts = rows.filter((r) => r.draft)
  const nextStart = rows
    .flatMap((r) => [r.published, r.draft].filter(Boolean))
    .filter((c) => c && c.validFrom > today)
    .sort((a, b) => (a?.validFrom ?? '').localeCompare(b?.validFrom ?? ''))[0]

  const typeRows = rows.filter((r) => r.card.scope.kind === 'experience')
  const offeringRows = rows.filter((r) => r.card.scope.kind === 'offering')

  return (
    <>
      <StatStrip
        items={[
          { label: 'Cards in force today', value: inForce.length, hint: `Pricing ${selling.length - uncovered.length} of ${selling.length} selling offerings` },
          { label: 'Drafts', value: drafts.length, hint: drafts.length ? drafts.map((r) => (r.draft ? cardLabel(r.draft) : '')).join(', ') : 'Nothing waiting to publish' },
          {
            label: apiPricing() ? 'Without a card' : 'On base rate only',
            value: uncovered.length,
            hint: uncovered.length ? (apiPricing() ? 'No card prices them today, so they can’t be sold' : 'No card prices them today') : 'Every selling offering has a card',
            tone: uncovered.length ? 'alert' : 'default',
          },
          { label: 'Next to start', value: nextStart ? formatCalendarDate(nextStart.validFrom, 'short') : '—', hint: nextStart ? `${nextStart.name} · ${CARD_STATUS[nextStart.status].label.toLowerCase()}` : 'No card starts later' },
        ]}
      />

      <Notice className="mb-6" title="Most specific wins" action={<Button size="small" variant="primary" onClick={() => setCreating({})}><Icon name="plus" size={15} />New rate card</Button>}>
        {apiPricing() ? (
          <p>
            An offering is priced by a published card — its own, else its tour type’s — and without one it can’t be booked. A card’s rules set the price; when
            several match a booking, the most specific one wins. Publishing never changes a booking already made.
          </p>
        ) : (
          <p>
            Without a published card, an offering sells at its base rate. A card’s rules can set a price or move the base rate up or down; when several match a
            departure, the most specific one wins. Publishing never changes a booking already made.
          </p>
        )}
        <SpecificityLadder layout="row" className="mt-3" />
      </Notice>

      <CardTable
        title="Tour-type cards"
        sub={apiPricing() ? 'The default for every offering of the tour type without a card of its own.' : 'The default every offering of the tour type sells at — each yacht’s own base rate, moved by these rules.'}
        rows={typeRows}
        today={today}
        empty="No tour type has a card yet."
      />
      <CardTable
        title="Offering cards"
        sub="An offering with its own card ignores its tour type’s for the dates it covers."
        rows={offeringRows}
        today={today}
        empty="No offering has a card of its own. They all follow their tour type."
      />

      {uncovered.length > 0 && (
        <Panel>
          {apiPricing() ? (
            <PanelHead title="On sale without a rate card" sub="No card is in force today for these offerings, so the booking service has no price for them." />
          ) : (
            <PanelHead title="Selling at the base rate every day" sub="No card is in force today for these offerings, so weekends, seasons and holidays cost the same as any other day." />
          )}
          <ul className="divide-y divide-line-soft/70">
            {uncovered.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-[25px] py-3.5 max-[600px]:px-4">
                <span>
                  <Link to={`/offerings/${o.id}`} className="font-medium hover:text-accent hover:underline">
                    {o.name}
                  </Link>
                  {!apiPricing() && <span className="block text-xs text-muted">Base rate {priceLabel(o.price.amount, o.experience)}</span>}
                </span>
                <Button size="small" onClick={() => setCreating({ scope: { kind: 'experience', id: o.experienceId } })}>
                  Create a {o.experience.name} card
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* Connected, there are no base rates: an offering is priced by its card alone. */}
      <CostPreview state={state} offerings={l.offeringList.filter((o) => o.status !== 'retired' && (apiPricing() || o.price.amount))} />

      {creating && (
        <NewCardDialog
          state={state}
          initialScope={creating.scope}
          onClose={() => setCreating(null)}
          onDone={(id) => {
            setCreating(null)
            toast('Draft rate card created')
            navigate(`/pricing/rate-cards/${id}`)
          }}
        />
      )}
    </>
  )
}

/**
 * @param {{
 *   title: string, sub: string, empty: string, today: string,
 *   rows: ReturnType<typeof cardRows>,
 * }} props
 */
function CardTable({ title, sub, rows, today, empty }) {
  return (
    <Panel>
      <PanelHead title={title} sub={sub} />
      {rows.length ? (
        <Table label={title}>
          <thead>
            <tr>
              <Th>Card</Th>
              <Th>{apiPricing() ? 'Sells' : 'Departures'}</Th>
              <Th>Rules</Th>
              <Th>Status</Th>
              <Th align="right">
                <span className="sr-only">Open</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const c = r.card
              const timing = !r.published ? null : r.published.validTo && r.published.validTo < today ? 'Ended' : r.published.validFrom > today ? 'Starts later' : 'In force'
              return (
                <tr key={r.lineage} className="hover:bg-row-hover/70">
                  <Td className="min-w-[220px]">
                    <Link to={`/pricing/rate-cards/${c.id}`} className="font-medium hover:text-accent hover:underline">
                      {c.name}
                    </Link>
                    <CellSub>
                      {r.scopeName}
                      {c.scope.kind === 'experience' ? ` · ${r.offerings.length} offering${r.offerings.length === 1 ? '' : 's'}` : ''}
                    </CellSub>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {validityLabel(c)}
                    {!apiPricing() && <CellSub>v{c.version}{r.versions.length > 1 ? ` · ${r.versions.length} versions` : ''}</CellSub>}
                  </Td>
                  <Td className="min-w-[200px]">
                    {c.entries.length ? `${c.entries.length} rule${c.entries.length === 1 ? '' : 's'}` : 'No rules yet'}
                    <CellSub>{c.entries.slice(0, 3).map((e) => e.label).filter(Boolean).join(' · ')}{c.entries.length > 3 ? ' …' : ''}</CellSub>
                  </Td>
                  <Td>
                    <span className="flex flex-wrap gap-1.5">
                      {timing && <StatusBadge status={timing} />}
                      {r.draft && <StatusBadge status="Draft" />}
                      {!r.published && !r.draft && <StatusBadge status={CARD_STATUS[c.status].label} />}
                    </span>
                    {r.draft && r.published && <CellSub>v{r.draft.version} drafted</CellSub>}
                  </Td>
                  <Td align="right">
                    <Button size="small" as={Link} to={`/pricing/rate-cards/${(r.draft ?? c).id}`}>
                      {r.draft ? 'Open draft' : 'Open'}
                    </Button>
                  </Td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="money" title="Nothing here yet">
          {empty}
        </EmptyState>
      )}
    </Panel>
  )
}
