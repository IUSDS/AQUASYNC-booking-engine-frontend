import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { CellSub, Table, Td, Th } from '../../../../ui/Table'
import { Notice } from '../../../../ui/Notice'
import { StatusBadge } from '../../../../components/StatusBadge'
import { DOCUMENT_STATE } from '../../../../domain/status'
import { isLive, lookup } from '../../../../domain/bookings'
import { GUEST_TYPES, describeParty } from './words'

/**
 * Guests & answers tab: the party, each guest's details and waiver, and the
 * booking questions (PRD §11.3 Screen 20).
 *
 * Guests whose details haven't been provided are shown as open places, never
 * given invented names — the manifest has to be true.
 *
 * @param {import('./types').TabProps} props
 */
export function GuestsTab({ booking, state, perms, open }) {
  const experience = lookup(state).experiences.get(booking.experienceId)
  // A question the experience no longer asks still shows here if this booking
  // answered it — the answer is part of the record.
  const answered = (/** @type {{ id: string }} */ q) =>
    Boolean(booking.answers[q.id]) || booking.guests.some((g) => g.answers[q.id])
  const asked = experience?.questions.filter((q) => !q.archived || answered(q)) ?? []
  const perGuest = asked.filter((q) => q.perGuest)
  const perBooking = asked.filter((q) => !q.perGuest)
  const unnamed = booking.guests.filter((g) => !g.name).length

  return (
    <>
      <Panel>
        <PanelHead
          title="Party"
          sub={describeParty(booking.party)}
          action={
            perms.operate && isLive(booking) ? (
              <Button size="small" onClick={() => open('party')}>
                Change party size
              </Button>
            ) : undefined
          }
        />
        {unnamed > 0 && (
          <div className="px-6 pt-5">
            <Notice tone="warning">
              {unnamed} guest{unnamed === 1 ? ' hasn’t' : 's haven’t'} added their details yet. Each guest signs their own waiver from the link in the lead guest’s confirmation.
            </Notice>
          </div>
        )}
        <Table label="Guest list" className="mt-3">
          <thead>
            <tr>
              <Th>#</Th>
              <Th>Guest</Th>
              <Th>Type</Th>
              {perGuest.map((q) => (
                <Th key={q.id}>{q.label}</Th>
              ))}
              <Th>Waiver</Th>
            </tr>
          </thead>
          <tbody>
            {booking.guests.map((guest, i) => (
              <tr key={guest.id}>
                <Td className="w-12 text-muted tabular-nums">{i + 1}</Td>
                <Td>
                  {guest.name ? (
                    <span className="font-medium">{guest.name}</span>
                  ) : (
                    <span className="text-muted italic">Details not yet provided</span>
                  )}
                  {i === 0 && <CellSub>Lead guest</CellSub>}
                </Td>
                <Td className="whitespace-nowrap">{GUEST_TYPES[/** @type {keyof typeof GUEST_TYPES} */ (guest.type)]}</Td>
                {perGuest.map((q) => (
                  <Td key={q.id} className="text-ink-soft">
                    {guest.answers[q.id] || <span className="text-muted">None given</span>}
                  </Td>
                ))}
                <Td>
                  <StatusBadge status={DOCUMENT_STATE[/** @type {keyof typeof DOCUMENT_STATE} */ (guest.waiver)]} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>

      <Panel>
        <PanelHead title="Booking questions" sub={`Asked for ${experience?.name}. Answers are shared with the crew where they affect the trip.`} />
        <PanelBody>
          <dl className="grid gap-4">
            {perBooking.map((q) => {
              const answer = booking.answers[q.id]
              return (
                <div key={q.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-4 border-b border-dashed border-hairline/70 pb-4 last:border-0 last:pb-0 max-[600px]:grid-cols-1 max-[600px]:gap-1">
                  <dt className="text-[13px] text-muted">
                    {q.label}
                    {q.required && <span className="ml-1 text-xs">(required)</span>}
                  </dt>
                  <dd className="text-sm">
                    {answer ? (
                      answer
                    ) : q.required ? (
                      <span className="font-medium text-status-warning-fg">Not answered yet</span>
                    ) : (
                      <span className="text-muted">Not answered</span>
                    )}
                  </dd>
                </div>
              )
            })}
          </dl>
        </PanelBody>
      </Panel>
    </>
  )
}
