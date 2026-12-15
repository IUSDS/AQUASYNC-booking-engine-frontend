import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { ChoiceCards, Field, Input, MoneyInput, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { Table, Td, Th } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { AuditTimeline } from '../../../../components/AuditTimeline'
import { formatMoney, money, parseAmount } from '../../../../domain/money'
import { addDays, formatCalendarDate, formatDateTime } from '../../../../domain/time'
import { CREDIT_KINDS, creditBalance, creditState } from '../../../../domain/charges'
import { extendCredit, issueCredit, voidCredit } from '../../../../api/pricing'
import { BookingLink } from '../../../../components/BookingLink'

/**
 * Issue a credit note or gift certificate. The code is generated; the
 * history says who issued it and why.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function IssueCreditDialog({ state, onClose, onDone }) {
  const [kind, setKind] = useState(/** @type {'credit_note'|'gift_certificate'} */ ('credit_note'))
  const [customerId, setCustomerId] = useState('')
  const [holder, setHolder] = useState('')
  const [amount, setAmount] = useState('')
  const [expiresOn, setExpiresOn] = useState(addDays(state.workspace.today, 365))
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const customers = [...state.customers].sort((a, b) => a.name.localeCompare(b.name))

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = issueCredit({
      kind,
      customerId: customerId || null,
      holder,
      amount: money(amount.trim() ? (parseAmount(amount) ?? 0) : 0),
      expiresOn: expiresOn || null,
      reason,
    })
    if (!result.ok) return setError(result.error)
    onDone(`${CREDIT_KINDS[kind].label} ${result.code} issued`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title="Issue a credit"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="issue-credit">
            Issue {CREDIT_KINDS[kind].label.toLowerCase()}
          </Button>
        </>
      }
    >
      <form id="issue-credit" onSubmit={submit} className="grid gap-5">
        <ChoiceCards
          legend="Kind"
          name="credit-kind"
          columns={2}
          value={kind}
          onChange={(v) => setKind(/** @type {'credit_note'|'gift_certificate'} */ (v))}
          options={Object.entries(CREDIT_KINDS).map(([value, k]) => ({ value, label: k.label, description: k.description }))}
        />
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          {kind === 'credit_note' ? (
            <Field label="Customer" required>
              <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Choose a customer…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.email}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="For" hint="Optional — who it was bought for.">
              <Input value={holder} onChange={(e) => setHolder(e.target.value)} />
            </Field>
          )}
          <Field label="Amount" required>
            <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Expires" hint="Blank: never">
            <Input type="date" value={expiresOn} min={addDays(state.workspace.today, 1)} onChange={(e) => setExpiresOn(e.target.value)} />
          </Field>
        </div>
        <Field label="Reason" required hint="Kept on the credit’s history.">
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * One credit: its balance, the bookings that drew on it, and its history —
 * with extending the expiry and voiding the balance as the only changes.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   credit: import('../../../../domain/charges').Credit,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function CreditDialog({ state, credit: c, onClose, onDone }) {
  const [mode, setMode] = useState(/** @type {'view'|'extend'|'void'} */ ('view'))
  const [date, setDate] = useState(c.expiresOn ? addDays(c.expiresOn, 180) : addDays(state.workspace.today, 365))
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const balance = creditBalance(c)
  const status = creditState(c, state.workspace.today)
  const customer = c.customerId ? state.customers.find((x) => x.id === c.customerId) : null
  const tz = state.workspace.timezone

  const act = () => {
    const result = mode === 'extend' ? extendCredit(c.id, { expiresOn: date, reason }) : voidCredit(c.id, { reason })
    if (!result.ok) return setError(result.error)
    onDone(mode === 'extend' ? `${c.code} now expires ${formatCalendarDate(date, 'medium')}` : `${c.code} voided`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={`${CREDIT_KINDS[c.kind].label} ${c.code}`}
      description={`${customer?.name ?? c.holder} · issued ${formatCalendarDate(c.issuedOn, 'medium')} · ${c.reason}`}
      footer={
        mode === 'view' ? (
          <>
            {c.status !== 'void' && <Button onClick={() => setMode('void')}>Void balance</Button>}
            {c.status !== 'void' && <Button onClick={() => setMode('extend')}>Extend expiry</Button>}
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </>
        ) : (
          <>
            <Button
              onClick={() => {
                setMode('view')
                setError(null)
              }}
            >
              Back
            </Button>
            <Button variant={mode === 'void' ? 'destructive' : 'primary'} onClick={act}>
              {mode === 'void' ? `Void ${formatMoney(balance, { cents: true })}` : 'Extend expiry'}
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-5">
        <dl className="grid grid-cols-3 gap-4 rounded-2xl bg-[#f6f8fb] p-5 max-[600px]:grid-cols-1">
          <div>
            <dt className="text-xs text-muted">Balance</dt>
            <dd className="mt-1 font-display text-[26px] leading-none tabular-nums">{formatMoney(balance, { cents: true })}</dd>
            <dd className="mt-1 text-xs text-muted">of {formatMoney(c.amount, { cents: true })}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">State</dt>
            <dd className="mt-1.5">
              <StatusBadge status={status} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Expires</dt>
            <dd className="mt-1 text-sm font-medium">{c.expiresOn ? formatCalendarDate(c.expiresOn, 'medium') : 'Never'}</dd>
          </div>
        </dl>

        {mode === 'view' && (
          <>
            <section>
              <h3 className="mb-2 text-[13px] font-semibold text-ink-soft">Redemptions</h3>
              {c.redemptions.length ? (
                <Table label="Redemptions">
                  <thead>
                    <tr>
                      <Th>When</Th>
                      <Th>Booking</Th>
                      <Th align="right">Amount</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.redemptions.map((r) => (
                      <tr key={r.id}>
                        <Td className="whitespace-nowrap">{formatDateTime(r.at, tz, 'medium')}</Td>
                        <Td>
                          <BookingLink bookingId={r.bookingId} className="font-medium hover:text-accent hover:underline">
                            {r.bookingId}
                          </BookingLink>
                          {r.amount.amount_cents < 0 && <span className="ml-2 text-xs text-muted">put back — the booking was cancelled by us</span>}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {r.amount.amount_cents < 0 ? '+' : '−'}
                          {formatMoney({ ...r.amount, amount_cents: Math.abs(r.amount.amount_cents) }, { cents: true })}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ) : (
                <p className="text-[13px] text-muted">Not used yet. Staff apply it on the phone-booking form; customers enter the code at checkout.</p>
              )}
            </section>
            <section>
              <h3 className="mb-3 text-[13px] font-semibold text-ink-soft">History</h3>
              <AuditTimeline events={c.audit} timeZone={tz} />
            </section>
          </>
        )}

        {mode === 'extend' && (
          <div className="grid gap-4">
            <Field label="New expiry" required>
              <Input type="date" value={date} min={addDays(state.workspace.today, 1)} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Reason" required>
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
        )}
        {mode === 'void' && (
          <div className="grid gap-4">
            <Notice tone="warning">The {formatMoney(balance, { cents: true })} left on it can’t be used. What was already redeemed stays on those bookings.</Notice>
            <Field label="Reason" required>
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </div>
    </Modal>
  )
}
