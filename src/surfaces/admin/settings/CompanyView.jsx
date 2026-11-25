import { useState } from 'react'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { ChoiceCards, Field, Input, Select } from '../../../ui/Field'
import { useToast } from '../../../hooks/useToast'
import { saveCompany } from '../../../api/settings'
import { nextReference } from '../../../domain/bookings'
import { CURRENCIES, LOCALES, MEASUREMENTS, TIMEZONES, formatLength } from '../../../domain/settings'

/**
 * Company settings (Screen 34): names, money, locale, time, units, the
 * booking reference, how tax shows, checkout holds, the schedule horizon and
 * the policies new tour types start from.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function CompanyView({ state }) {
  const toast = useToast()
  const w = state.workspace
  const owner = state.session.role === 'Owner admin'
  const [openedAt, setOpenedAt] = useState(w.settingsUpdatedAt ?? null)
  const [draft, setDraft] = useState({
    company: w.company,
    currency: w.currency,
    locale: w.locale,
    timezone: w.timezone,
    measurement: w.measurement,
    referencePrefix: w.referencePrefix,
    taxDisplay: w.taxDisplay,
    holdMinutes: String(w.scheduling.holdMinutes),
    horizonDays: String(w.scheduling.horizonDays),
    defaultPolicies: w.defaultPolicies,
  })
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const set = (/** @type {Partial<typeof draft>} */ patch) => {
    setDraft({ ...draft, ...patch })
    setError(null)
  }
  const next = nextReference({ ...state, workspace: { ...w, referencePrefix: draft.referencePrefix.toUpperCase() || w.referencePrefix } })
  const sample = state.yachts.find((y) => y.specs.lengthFt)

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = saveCompany({ ...draft, holdMinutes: Number(draft.holdMinutes), horizonDays: Number(draft.horizonDays) }, openedAt)
    if (!r.ok) return setError(r.error)
    setOpenedAt('updatedAt' in r ? (r.updatedAt ?? null) : null)
    toast('Company settings saved')
  }

  return (
    <form onSubmit={submit} noValidate>
      <fieldset disabled={!owner} className="grid grid-cols-2 items-start gap-5 max-[1000px]:grid-cols-1">
        <Panel className="mb-0">
          <PanelHead title="Company" />
          <PanelBody className="grid gap-4">
            <Field label="Trading name" hint="On the booking site, in the console and in every email." required>
              <Input value={draft.company} onChange={(e) => set({ company: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
              <Field label="Currency" hint={state.bookings.length ? 'Fixed — there are bookings in it.' : undefined}>
                <Select value={draft.currency} onChange={(e) => set({ currency: e.target.value })} disabled={state.bookings.length > 0}>
                  {Object.entries(CURRENCIES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Units">
                <Select value={draft.measurement} onChange={(e) => set({ measurement: e.target.value })}>
                  {Object.entries(MEASUREMENTS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {sample && (
              <p className="-mt-2 text-xs text-muted">
                {sample.name} shows as {formatLength(sample.specs.lengthFt, draft.measurement)}.
              </p>
            )}
            <Field label="Locale" hint="How dates and money read on the booking site and in emails.">
              <Select value={draft.locale} onChange={(e) => set({ locale: e.target.value })}>
                {Object.entries(LOCALES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Company time zone" hint="For the console and reports. Each fleet keeps its own zone for departures.">
              <Select value={draft.timezone} onChange={(e) => set({ timezone: e.target.value })}>
                {TIMEZONES.map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </Select>
            </Field>
          </PanelBody>
        </Panel>

        <Panel className="mb-0">
          <PanelHead title="Bookings" />
          <PanelBody className="grid gap-4">
            <Field label="Reference prefix" hint={`The next booking will be ${next}. Existing references don’t change.`} required>
              <Input value={draft.referencePrefix} onChange={(e) => set({ referencePrefix: e.target.value.toUpperCase().slice(0, 5) })} className="font-mono uppercase" />
            </Field>
            <ChoiceCards
              legend="Prices on the booking site"
              name="tax-display"
              value={draft.taxDisplay}
              onChange={(v) => set({ taxDisplay: v })}
              columns={2}
              options={[
                { value: 'exclusive', label: 'Before tax', description: '“$1,350 + tax” — tax is added at checkout.' },
                { value: 'inclusive', label: 'Tax included', description: '“$1,431 incl. tax” — the total they’ll pay.' },
              ]}
            />
            <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
              <Field label="Checkout hold · minutes" hint="Seats held while a customer pays.">
                <Input type="number" min={5} max={30} value={draft.holdMinutes} onChange={(e) => set({ holdMinutes: e.target.value })} />
              </Field>
              <Field label="Build schedules ahead · days" hint={`Templates’ default, up to ${w.scheduling.maxHorizonDays}.`}>
                <Input type="number" min={14} max={w.scheduling.maxHorizonDays} value={draft.horizonDays} onChange={(e) => set({ horizonDays: e.target.value })} />
              </Field>
            </div>
          </PanelBody>
        </Panel>

        <Panel className="mb-0">
          <PanelHead title="Default policies" sub="What a new tour type starts with — and what an offering uses when neither it nor its tour type chooses." />
          <PanelBody className="grid gap-4">
            {/** @type {const} */ ([
              ['cancellation', 'Cancellation', state.cancellationPolicies],
              ['deposit', 'Deposit', state.depositPolicies],
              ['weather', 'Weather', state.weatherPolicies],
            ]).map(([k, label, list]) => (
              <Field key={k} label={label}>
                <Select value={draft.defaultPolicies[k]} onChange={(e) => set({ defaultPolicies: { ...draft.defaultPolicies, [k]: e.target.value } })}>
                  {list
                    .filter((p) => p.status !== 'archived')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} v{p.version}
                      </option>
                    ))}
                </Select>
              </Field>
            ))}
          </PanelBody>
        </Panel>
      </fieldset>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {owner ? (
          <Button variant="primary" type="submit">
            Save company settings
          </Button>
        ) : (
          <p className="text-sm text-muted">Only the owner changes company settings.</p>
        )}
        {error && <Notice tone="critical" className="flex-1">{error}</Notice>}
      </div>
    </form>
  )
}
