import { useEffect, useState } from 'react'
import { Button } from '../../../../ui/Button'
import { Field, Input } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { get } from '../../../../api/http'
import { reasonMessage } from '../../../../domain/reasons'

/**
 * One failing check in staff words, with what the API said about it.
 *
 * @param {string} code
 * @param {any} data
 */
function words(code, data) {
  if (code === 'CREW_UNAVAILABLE' && data.crew?.detail) return data.crew.detail
  if (code === 'SLOT_CLOSED') {
    const status = data.inputs?.slot_status
    return status === 'full' ? 'Every seat is sold or held.' : `The departure is ${status ?? 'closed'}.`
  }
  return reasonMessage(/** @type {import('../../../../domain/reasons').ReasonCode} */ (code), 'staff', { remaining: data.capacity_remaining })
}

/**
 * Connected only: whether the booking service would sell this departure to a
 * party of a given size right now, and every reason it wouldn't — not just
 * the first. The API checks what the console can't see from here: holds in
 * progress, crew who are free, resources and the padding around other trips.
 *
 * @param {{ slot: import('../../../../api/store').WorkspaceState['slots'][number], minimum: number }} props
 */
export function ExplainPanel({ slot, minimum }) {
  const [party, setParty] = useState(String(minimum))
  const [asked, setAsked] = useState(minimum)
  const [answer, setAnswer] = useState(/** @type {{ ok: true, data: any } | { ok: false, error: string } | null} */ (null))

  useEffect(() => {
    let live = true
    get(`/v2/admin/availabilities/${slot.id}/explain`, { query: { party_size: asked } }).then((r) => {
      if (live) setAnswer(r.ok ? { ok: true, data: r.data } : { ok: false, error: r.error })
    })
    return () => {
      live = false
    }
  }, [slot.id, slot.updatedAt, asked])

  const size = Math.floor(Number(party))
  const valid = Number.isInteger(size) && size >= 1 && size <= 500
  const data = answer?.ok ? answer.data : null
  const failures = /** @type {string[]} */ (data?.all_failures ?? [])

  return (
    <section aria-label="Can it be booked?" className="grid gap-3 rounded-2xl border border-line px-4 py-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-semibold text-ink-soft">Can it be booked?</h3>
          <p className="mt-0.5 text-xs text-muted">The booking service checks it as a customer would book it now.</p>
        </div>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!valid) return
            setAnswer(null)
            setAsked(size)
          }}
        >
          <Field label="Party of" className="w-[96px]">
            <Input type="number" inputMode="numeric" min={1} max={500} value={party} onChange={(e) => setParty(e.target.value)} />
          </Field>
          <Button type="submit" size="small" disabled={!valid}>
            Check
          </Button>
        </form>
      </div>
      {!answer && <p className="text-[13px] text-muted">Asking the booking service…</p>}
      {answer && !answer.ok && <Notice tone="critical">{answer.error}</Notice>}
      {data &&
        (data.bookable ? (
          <Notice tone="success">
            A party of {data.party_size} can book it — {data.capacity_remaining} {data.capacity_remaining === 1 ? 'seat' : 'seats'} left.
          </Notice>
        ) : (
          <Notice tone="warning" title={`A party of ${data.party_size} can’t book it`}>
            <ul className="mt-1 grid gap-0.5">
              {(failures.length ? failures : [data.reason_code]).filter(Boolean).map((code) => (
                <li key={code}>{words(code, data)}</li>
              ))}
            </ul>
          </Notice>
        ))}
    </section>
  )
}
