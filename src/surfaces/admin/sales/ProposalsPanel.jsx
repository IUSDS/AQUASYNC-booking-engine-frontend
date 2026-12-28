import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { TextLink } from '../../../ui/TextLink'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { newProposalLink, revokeProposal } from '../../../api/sales'
import { isOpen, proposalBadge, proposalPrice, sinceLabel } from '../../../domain/sales'
import { lookup } from '../../../domain/bookings'
import { formatCalendarDate } from '../../../domain/time'
import { LinkDialog } from './LinkDialog'

/** @typedef {import('../../../domain/sales').Enquiry} Enquiry */
/** @typedef {import('../../../domain/sales').Proposal} Proposal */

/**
 * The deal's proposals, newest version first. One the client approved leads
 * to the booking form with their choice filled in; a sent one gives its link
 * again, or a new version.
 *
 * @param {{ e: Enquiry, now: string }} props
 */
export function ProposalsPanel({ e, now }) {
  const toast = useToast()
  const [link, setLink] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const list = e.proposals
  if (list && !list.length) return null

  /** @param {Proposal} p */
  const share = async (p) => {
    setBusy(true)
    const r = await newProposalLink(e.id, p.id)
    setBusy(false)
    if (r.ok) setLink(r.data.token)
    else toast(r.error)
  }
  /** @param {Proposal} p */
  const withdraw = async (p) => {
    setBusy(true)
    const r = await revokeProposal(e.id, p.id)
    setBusy(false)
    toast(r.ok ? 'Withdrawn. Its link no longer opens.' : r.error)
  }

  return (
    <Panel>
      <PanelHead title="Proposals" />
      {!list && <p className="px-[25px] py-5 text-sm text-muted">Loading…</p>}
      <ul>
        {list?.map((p) => {
          const chosen = p.options.find((o) => o.id === p.approved_option_id)
          const seen = p.status === 'sent' ? (p.view_count ? `Opened ${p.view_count} time${p.view_count === 1 ? '' : 's'}, last ${sinceLabel(/** @type {string} */ (p.last_viewed_at), now)}` : 'Not opened yet') : null
          return (
            <li key={p.id} className="border-b border-line-soft/50 px-[25px] py-[18px] last:border-0 max-[600px]:px-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/sales/${e.id}/proposals/${p.id}`} className="text-sm font-medium hover:text-accent hover:underline">
                    {p.title}
                  </Link>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    {[`Version ${p.version}`, p.options.map((o) => o.yacht_name).join(', '), proposalPrice(p), p.sent_at && `Sent ${sinceLabel(p.sent_at, now)}`, p.status === 'sent' && p.valid_until && `Open until ${formatCalendarDate(p.valid_until)}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {seen && <p className="mt-0.5 text-xs text-ink-soft">{seen}</p>}
                  {chosen && (
                    <p className="mt-1.5 text-[13px]">
                      {p.decided_by} chose <strong className="font-semibold">{chosen.yacht_name}</strong>
                    </p>
                  )}
                  {p.client_note && <p className="mt-1 text-[13px] text-ink-soft">“{p.client_note}”</p>}
                </div>
                <StatusBadge status={proposalBadge(p)} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {p.status === 'draft' && (
                  <Button as={Link} size="small" variant="primary" to={`/sales/${e.id}/proposals/${p.id}`}>
                    Finish and send
                  </Button>
                )}
                {p.status === 'approved' && chosen && isOpen(e) && <BookChoice e={e} option={chosen} />}
                {['sent', 'approved'].includes(p.status) && (
                  <Button size="small" disabled={busy} onClick={() => share(p)}>
                    Get client link
                  </Button>
                )}
                {p.status !== 'draft' && isOpen(e) && (
                  <Button as={Link} size="small" to={`/sales/${e.id}/proposals/new?from=${p.id}`}>
                    New version
                  </Button>
                )}
                {p.status === 'sent' && (
                  <Button size="small" variant="danger" disabled={busy} onClick={() => withdraw(p)}>
                    Withdraw
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {link && <LinkDialog e={e} token={link} title="Client link" onClose={() => setLink(null)} />}
    </Panel>
  )
}

/** To the booking form with the client's choice filled in. @param {{ e: Enquiry, option: import('../../../domain/sales').ProposalOption }} props */
function BookChoice({ e, option: o }) {
  const state = useWorkspace()
  const offering = o.offering_id ? lookup(state).resolvedOfferings.get(o.offering_id) : null
  if (!offering) return <TextLink to="/bookings/new">New booking</TextLink>
  const query = new URLSearchParams(
    Object.entries({ yacht: offering.yachtId, experience: offering.experienceId, date: o.trip_date, time: o.trip_time, party: e.guests ? String(e.guests) : null, customer: e.customer_id }).filter(
      /** @returns {x is [string, string]} */ (x) => Boolean(x[1]),
    ),
  )
  return (
    <Button as={Link} size="small" variant="primary" to={`/bookings/new?${query}`}>
      Book {o.yacht_name}
    </Button>
  )
}
