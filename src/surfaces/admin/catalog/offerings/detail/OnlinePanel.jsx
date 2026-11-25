import { useEffect, useState } from 'react'
import { Panel, PanelBody, PanelHead } from '../../../../../ui/Panel'
import { Button } from '../../../../../ui/Button'
import { Field, Input } from '../../../../../ui/Field'
import { Notice } from '../../../../../ui/Notice'
import { StatusBadge } from '../../../../../components/StatusBadge'
import { get } from '../../../../../api/http'
import { reasonMessage } from '../../../../../domain/reasons'
import { addDays, apiInstant, formatCalendarDate, formatTime, localDate } from '../../../../../domain/time'
import { statusPhrase } from '../../../../../domain/yachts'

/** How far ahead the check looks. */
const DAYS = 30

/**
 * Connected only: this offering as the booking site sees it, read from the
 * public catalog — whether it's listed at all, and its next departures for a
 * party of a given size, each bookable or with the reason it isn't.
 *
 * @param {{ offering: import('../../../../../domain/offerings').Offering, today: string }} props
 */
export function OnlinePanel({ offering: o, today }) {
  const [party, setParty] = useState(String(o.party.min))
  const [asked, setAsked] = useState(o.party.min)
  const [answer, setAnswer] = useState(/** @type {{ ok: true, listed: boolean, timezone: string, slots: any[] } | { ok: false, error: string } | null} */ (null))

  useEffect(() => {
    let live = true
    Promise.all([
      get('/v2/catalog/offerings', { query: { yacht_id: o.yachtId } }),
      get(`/v2/offerings/${o.id}/availabilities`, {
        query: { from: new Date().toISOString(), to: `${addDays(today, DAYS)}T23:59:59Z`, party_size: asked, include_unbookable: true },
      }),
    ]).then(([listing, slots]) => {
      if (!live) return
      if (!listing.ok) return setAnswer({ ok: false, error: listing.error })
      if (!slots.ok) return setAnswer({ ok: false, error: slots.error })
      setAnswer({
        ok: true,
        listed: (listing.data?.offerings ?? []).some((/** @type {any} */ x) => x.id === o.id),
        timezone: slots.data?.timezone ?? o.yacht.timezone,
        slots: (slots.data?.availabilities ?? []).filter((/** @type {any} */ s) => s.status !== 'cancelled'),
      })
    })
    return () => {
      live = false
    }
  }, [o.id, o.yachtId, o.status, o.yacht.timezone, asked, today])

  const size = Math.floor(Number(party))
  const valid = Number.isInteger(size) && size >= 1 && size <= 500
  // Why the site wouldn't list it, from what the console knows.
  const why = [
    o.status !== 'active' && 'the offering isn’t active',
    o.experience.status !== 'published' && `${o.experience.name} isn’t published`,
    o.yacht.status !== 'active' && `${o.yacht.name} is ${statusPhrase(o.yacht.status)}`,
  ].filter(Boolean)
  const bookable = answer?.ok ? answer.slots.filter((s) => s.bookable).length : 0

  return (
    <Panel className="mt-5">
      <PanelHead title="On the booking site" sub={`What customers see, read from the public catalog — the next ${DAYS} days.`} />
      <PanelBody className="grid gap-4 max-[600px]:px-4">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!valid) return
            setAnswer(null)
            setAsked(size)
          }}
        >
          <Field label="Party of" className="w-[110px]">
            <Input type="number" inputMode="numeric" min={1} max={500} value={party} onChange={(e) => setParty(e.target.value)} />
          </Field>
          <Button type="submit" size="small" disabled={!valid}>
            Check
          </Button>
        </form>
        {!answer && <p className="text-[13px] text-muted">Asking the booking site…</p>}
        {answer && !answer.ok && <Notice tone="critical">{answer.error}</Notice>}
        {answer?.ok && (
          <>
            {answer.listed ? (
              <Notice tone={bookable ? 'success' : 'warning'}>
                Listed on the booking site.{' '}
                {bookable
                  ? `A party of ${asked} can book ${bookable} of its next ${answer.slots.length} departure${answer.slots.length === 1 ? '' : 's'}.`
                  : answer.slots.length
                    ? `A party of ${asked} can’t book any of its next ${answer.slots.length} departure${answer.slots.length === 1 ? '' : 's'}.`
                    : 'It has no departures in the next 30 days.'}
              </Notice>
            ) : (
              <Notice tone="warning" title="Not on the booking site">
                {why.length ? `Customers can’t see it: ${why.join(', ')}.` : 'Customers can’t see it yet — it needs to be on sale with a published tour type and an active yacht.'}
              </Notice>
            )}
            {answer.slots.length > 0 && (
              <ul className="grid gap-1.5" aria-label="Next departures online">
                {answer.slots.slice(0, 10).map((s) => {
                  const at = /** @type {string} */ (apiInstant(s.starts_at))
                  return (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-white px-3.5 py-2.5 text-[13px] shadow-[inset_0_0_0_1px_#e1e7ef]">
                      <span>
                        <span className="font-medium text-ink">
                          {formatCalendarDate(localDate(at, answer.timezone), 'weekday')} · {formatTime(at, answer.timezone)}
                        </span>
                        <span className="block text-xs text-muted">
                          {s.bookable
                            ? `${s.capacity_remaining} of ${s.capacity_total} ${s.charter_mode === 'exclusive' ? 'guests' : 'seats'} free`
                            : (s.reason_detail ?? reasonMessage(s.reason_code, 'staff', { remaining: s.capacity_remaining }))}
                        </span>
                      </span>
                      <StatusBadge status={s.bookable ? 'Bookable' : 'Not bookable'} />
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </PanelBody>
    </Panel>
  )
}
