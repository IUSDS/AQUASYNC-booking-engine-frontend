import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { StatStrip } from '../../../ui/StatStrip'
import { Panel } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { Tabs } from '../../../ui/Tabs'
import { EmptyState } from '../../../ui/EmptyState'
import { Field, Input, Select } from '../../../ui/Field'
import { CellSub, SortTh, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { CUSTOMER_SORTS, consentLabel, customerRows, customersOverview, dueLabel, tagsInUse } from '../../../domain/customers'
import { formatMoney } from '../../../domain/money'
import { formatCalendarDate, localDate, relativeDay } from '../../../domain/time'
import { downloadCsv } from '../../../lib/csv'
import { customerPermissions } from './permissions'
import { CustomerDialog } from './CustomerDialog'
import { liveParams } from '../../../lib/url'
import { CONNECTED, canStore, waitingOn } from '../../../api/source'
import { ModuleLoad } from '../../../components/ModuleLoad'

const LIFECYCLES = [
  { key: '', label: 'All' },
  { key: 'Repeat', label: 'Repeat' },
  { key: 'Customer', label: 'Customers' },
  { key: 'Lead', label: 'Leads' },
  { key: 'Dormant', label: 'Dormant' },
  // Connected, a customer the business is done with is archived; nobody is erased.
  CONNECTED ? { key: 'Archived', label: 'Archived' } : { key: 'Erased', label: 'Erased' },
]

/**
 * Customers (PRD §11.3 Screen 30): everyone who has booked or asked for a
 * quote, one record per email. Search by name, email or phone; narrow by
 * where they are in the lifecycle, a tag, or whether they'll hear from us.
 * Open privacy requests sit on top — they have a legal deadline.
 */
export function CustomersPage() {
  const state = useWorkspace()
  const waiting = waitingOn(state, ['customers', 'bookings', 'quotes'])
  if (waiting) return <ModuleLoad {...waiting} />
  return <Customers />
}

function Customers() {
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)
  const perms = customerPermissions(state.session.role)
  const today = state.workspace.today

  const filter = {
    q: params.get('q') ?? '',
    lifecycle: params.get('lifecycle') ?? '',
    tag: params.get('tag') ?? '',
    consent: params.get('consent') ?? '',
  }
  const sortKey = /** @type {keyof typeof CUSTOMER_SORTS} */ (CUSTOMER_SORTS[/** @type {keyof typeof CUSTOMER_SORTS} */ (params.get('sort') ?? '')] ? params.get('sort') : 'active')
  const dir = params.get('dir') === 'asc' ? 'asc' : params.get('dir') === 'desc' ? 'desc' : sortKey === 'name' ? 'asc' : 'desc'
  const rows = [...customerRows(state, filter)].sort((a, b) => (dir === 'asc' ? 1 : -1) * CUSTOMER_SORTS[sortKey](a, b))
  const overview = customersOverview(state)
  const tags = tagsInUse(state)

  /** @param {Record<string, string | null>} patch */
  const update = (patch) => {
    setParams(
      () => {
        const next = liveParams()
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        return next
      },
      { replace: true },
    )
  }
  const onSort = (/** @type {string} */ key) => update({ sort: key, dir: sortKey === key && dir === 'desc' ? 'asc' : 'desc' })

  const exportRows = () =>
    downloadCsv(`aquasync-customers-${today}.csv`, [
      ['Name', 'Email', 'Phone', 'Language', 'Status', 'Trips booked', 'Trips sailed', 'Upcoming', 'Lifetime paid', 'Marketing emails', 'Tags', 'Customer since'],
      ...rows
        .filter((r) => r.summary.lifecycle !== 'Erased')
        .map(({ customer: c, summary: x }) => [
          c.name,
          c.email ?? '',
          c.phone ?? '',
          c.language,
          x.lifecycle,
          x.booked.length,
          x.sailed.length,
          x.upcoming.length,
          (x.lifetime.amount_cents / 100).toFixed(2),
          consentLabel(c, 'marketing_email'),
          c.tags.join('; '),
          c.createdAt.slice(0, 10),
        ]),
    ])

  const first = canStore('customerPrivacy') ? overview.requests[0] : undefined
  const profile = canStore('customerProfile')

  return (
    <>
      <PageHeader
        eyebrow="Guest services"
        title="Customers"
        sub="One record per guest, matched on email — every trip and quote, what they’ve agreed to hear from us, and what the team has noted."
        actions={
          <>
            {perms.exportList && (
              <Button onClick={exportRows} disabled={!rows.length}>
                <Icon name="download" size={16} />
                Export CSV
              </Button>
            )}
            {perms.edit && (
              <Button variant="primary" onClick={() => setAdding(true)}>
                <Icon name="plus" size={16} />
                Add customer
              </Button>
            )}
          </>
        }
      />

      {first && (
        <Notice
          tone={first.daysLeft < 7 ? 'critical' : 'warning'}
          title={`${overview.requests.length} privacy request${overview.requests.length === 1 ? '' : 's'} open`}
          action={
            <Link to={`/customers/${first.customer.id}/privacy`} className="text-[13px] font-semibold underline">
              Open {first.customer.name}
            </Link>
          }
          className="mb-5"
        >
          {first.customer.name} asked to {first.request.kind === 'erasure' ? 'be erased' : 'be sent their data'} · {dueLabel(first.request, today)}
          {overview.requests.length > 1 ? ` · and ${overview.requests.length - 1} more` : ''}
        </Notice>
      )}

      <StatStrip
        items={[
          { label: 'Customers', value: overview.total, hint: `${overview.leads} lead${overview.leads === 1 ? '' : 's'} still to book` },
          { label: 'Repeat guests', value: overview.repeat, hint: `${overview.repeatRate}% of customers have booked again` },
          ...(profile
            ? [
                { label: 'Opted in to marketing', value: overview.optedIn, hint: `of ${overview.total} — only they get offers` },
                {
                  label: 'Privacy requests',
                  value: overview.requests.length,
                  hint: first ? dueLabel(first.request, today) : 'None open',
                  tone: /** @type {'alert' | 'default'} */ (overview.requests.some((r) => r.daysLeft < 7) ? 'alert' : 'default'),
                },
              ]
            : [
                { label: 'Leads', value: overview.leads, hint: 'Quoted or added, not booked yet' },
                { label: 'Archived', value: overview.counts.Archived, hint: 'Left off the list' },
              ]),
        ]}
      />

      <Panel>
        <div className="flex flex-col gap-4 px-6 pt-6 pb-5 max-[600px]:px-4">
          <Tabs
            label="Lifecycle"
            value={filter.lifecycle}
            onChange={(key) => update({ lifecycle: key || null })}
            items={LIFECYCLES.map((x) => ({
              key: x.key,
              label: x.label,
              count: x.key ? overview.counts[/** @type {keyof typeof overview.counts} */ (x.key)] : overview.total,
            }))}
          />
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Search" className="min-w-[260px] flex-[2] max-[600px]:min-w-full">
              <Input type="search" value={filter.q} onChange={(e) => update({ q: e.target.value })} placeholder="Name, email or phone" />
            </Field>
            {profile && (
              <>
                <Field label="Tag" className="min-w-[170px] flex-1">
                  <Select value={filter.tag} onChange={(e) => update({ tag: e.target.value })}>
                    <option value="">Any tag</option>
                    {tags.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Marketing" className="min-w-[200px] flex-1">
                  <Select value={filter.consent} onChange={(e) => update({ consent: e.target.value })}>
                    <option value="">Anyone</option>
                    <option value="marketing_in">Opted in to marketing emails</option>
                    <option value="not_asked">Never asked</option>
                  </Select>
                </Field>
              </>
            )}
          </div>
        </div>

        {rows.length ? (
          <Table label="Customers">
            <thead>
              <tr>
                <SortTh label="Customer" sortKey="name" sort={{ key: sortKey, dir }} onSort={onSort} />
                <Th>Status</Th>
                <SortTh label="Trips" sortKey="trips" sort={{ key: sortKey, dir }} onSort={onSort} />
                <SortTh label="Activity" sortKey="active" sort={{ key: sortKey, dir }} onSort={onSort} />
                <SortTh label="Lifetime paid" sortKey="value" sort={{ key: sortKey, dir }} onSort={onSort} align="right" />
                {profile && <Th>Marketing</Th>}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ customer: c, summary: x }) => (
                <tr key={c.id} className="cursor-pointer transition-colors hover:bg-row-hover" onClick={() => navigate(`/customers/${c.id}`)}>
                  <Td>
                    <Link to={`/customers/${c.id}`} className="font-medium hover:text-accent hover:underline" onClick={(e) => e.stopPropagation()}>
                      {c.name}
                    </Link>
                    <CellSub>{c.email ?? (c.erasedAt ? `Erased ${formatCalendarDate(c.erasedAt.slice(0, 10), 'medium')}` : (c.phone ?? '—'))}</CellSub>
                    {c.tags.length > 0 && (
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {c.tags.map((t) => (
                          <span key={t} className="rounded-full bg-accent-wash/70 px-2 py-0.5 text-[11px] font-medium text-tab-selected-fg">
                            {t}
                          </span>
                        ))}
                      </span>
                    )}
                  </Td>
                  <Td>
                    <span className="flex flex-wrap gap-1">
                      <StatusBadge status={x.lifecycle} />
                      {x.openRequests.length > 0 && <StatusBadge status="Request open" />}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">
                    {x.booked.length} booked
                    <CellSub>
                      {x.sailed.length} sailed{x.upcoming.length ? ` · ${x.upcoming.length} upcoming` : ''}
                      {x.openQuotes.length ? ` · ${x.openQuotes.length} quote${x.openQuotes.length === 1 ? '' : 's'} open` : ''}
                    </CellSub>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {x.nextTrip ? (
                      <>
                        Next trip {relativeDay(localDate(x.nextTrip.starts_at, x.nextTrip.timezone), today)}
                        <CellSub>{x.nextTrip.id}</CellSub>
                      </>
                    ) : x.lastActive ? (
                      <span className="first-letter:uppercase">{relativeDay(x.lastActive, today)}</span>
                    ) : (
                      '—'
                    )}
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {formatMoney(x.lifetime)}
                  </Td>
                  {profile && <Td>{x.lifecycle === 'Erased' ? '—' : <StatusBadge status={consentLabel(c, 'marketing_email')} />}</Td>}
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="users" title="No customers match">
            {filter.q ? `Nobody matches “${filter.q}”. Try part of their email or the last digits of their phone.` : 'Try another filter.'}
          </EmptyState>
        )}
      </Panel>

      {adding && (
        <CustomerDialog
          onClose={() => setAdding(false)}
          onDone={(message, id) => {
            setAdding(false)
            toast(message)
            navigate(`/customers/${id}`)
          }}
        />
      )}
    </>
  )
}
