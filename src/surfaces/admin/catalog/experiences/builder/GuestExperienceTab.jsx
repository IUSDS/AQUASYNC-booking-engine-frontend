import { Link } from 'react-router-dom'
import { Checkbox, Field, Input, MoneyInput, Textarea } from '../../../../../ui/Field'
import { MediaEditor } from '../../../../../components/MediaEditor'
import { StatusBadge } from '../../../../../components/StatusBadge'
import { ADDON_STATUS, addonPriceLabel, attachable, noticeWords } from '../../../../../domain/addons'
import { CONNECTED, canStore } from '../../../../../api/source'
import { isRequired } from '../../../../../domain/documents'
import { QuestionBuilder } from './QuestionBuilder'
import { cx } from '../../../../../lib/cx'

/**
 * Experience (PRD Screen 7): what the guest gets and is asked — the words and
 * photos customers read, the add-ons this trip may offer (a fishing charter
 * never offers wedding flowers), the documents it requires and its booking
 * questions.
 *
 * Each add-on offered here can have its own terms on this trip — a price, a
 * cap per booking, a notice — and can be required (always on the booking) or
 * ticked to start with. Connected, the booking service keeps the description,
 * the photos and the add-ons; the rest isn't offered (`canStore`).
 *
 * @param {import('./CommercialTab').BuilderTabProps} props
 */
export function GuestExperienceTab({ state, experience, draft, setDraft, canEdit }) {
  /** @type {ReturnType<typeof import('./forms').experienceDraft>} */
  const d = draft
  const set = (/** @type {Partial<typeof d>} */ patch) => setDraft({ ...d, ...patch })
  const link = (/** @type {string} */ id) => d.addons.find((a) => a.addonId === id)
  const setLink = (/** @type {string} */ id, /** @type {Partial<typeof d.addons[number]> | null} */ patch) =>
    set({
      addons:
        patch === null
          ? d.addons.filter((a) => a.addonId !== id)
          : link(id)
            ? d.addons.map((a) => (a.addonId === id ? { ...a, ...patch } : a))
            : [...d.addons, { addonId: id, priceOverride: '', required: false, preselected: false, maxQuantity: '', leadHours: '', ...patch }],
    })
  const words = d.description.trim().split(/\s+/).filter(Boolean).length
  const content = canStore('tourTypeContent')
  // What can be offered: anything not retired or archived, and whatever this trip already offers.
  const catalog = state.addons
    .filter((a) => attachable(a) || experience.addons.some((l) => l.addonId === a.id))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name))

  return (
    <>
      <section className="grid gap-4">
        {content && (
          <Field label="Summary" hint="One line for cards and search results.">
            <Input value={d.summary} maxLength={120} onChange={(e) => set({ summary: e.target.value })} placeholder="e.g. Four hours on the bay — just your party and the crew." />
          </Field>
        )}
        <Field label="Description" required hint={`${words} word${words === 1 ? '' : 's'} · the experience page leads with this. A couple of sentences at least.`}>
          <Textarea value={d.description} rows={4} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        {content && (
          <Field label="Itinerary" hint="The shape of the day, in order. Separate stops with ·">
            <Textarea value={d.itinerary} rows={2} onChange={(e) => set({ itinerary: e.target.value })} />
          </Field>
        )}
      </section>

      <section className="grid gap-3">
        <div>
          <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Photos</h3>
          <p className="mt-0.5 text-xs text-muted">At least one before publishing. Offerings can add their own; otherwise they use these and the yacht’s.</p>
        </div>
        <MediaEditor
          ownerId={experience.id}
          ownerName={experience.name}
          photos={d.media}
          onChange={(media) => set({ media })}
          canEdit={canEdit}
          uploads={CONNECTED}
          library={!CONNECTED}
          categories={canStore('photoCategories')}
          emptyText="No photos yet. The hero leads the experience on cards and on the booking site."
        />
      </section>

      <section className="grid gap-3">
        <div>
          <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Add-ons this experience offers</h3>
          <p className="mt-0.5 text-xs text-muted">
            Only these can be added to its bookings, on the terms set here — blank keeps the add-on’s own. A required add-on is always on the booking and can’t be removed.
          </p>
        </div>
        {catalog.length === 0 ? (
          <p className="rounded-xl bg-white/60 px-4 py-3 text-[13px] text-muted">
            No add-ons in the catalog yet.{' '}
            <Link to="/add-ons" className="font-medium text-accent hover:underline">
              Add them to the catalog
            </Link>{' '}
            first, then offer them here.
          </p>
        ) : (
          <ul className="grid grid-cols-2 items-start gap-2.5 max-[900px]:grid-cols-1">
            {catalog.map((addon) => {
              const l = link(addon.id)
              const hoursOwn = addon.leadMinutes / 60
              return (
                <li key={addon.id} className={cx('rounded-xl border px-3.5 py-3 transition-colors', l ? 'border-accent/40 bg-accent-wash/50' : 'border-field-line bg-white/70')}>
                  <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" checked={Boolean(l)} onChange={(e) => setLink(addon.id, e.target.checked ? {} : null)} className="mt-0.5 size-[18px] shrink-0 accent-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-ink-soft">{addon.name}</span>
                        {addon.status !== 'active' && <StatusBadge status={ADDON_STATUS[/** @type {keyof typeof ADDON_STATUS} */ (addon.status)]} />}
                      </span>
                      <span className="block text-xs text-muted">
                        {[addonPriceLabel(addon), addon.leadMinutes ? `${noticeWords(addon.leadMinutes)} notice` : null, addon.extendsMinutes ? 'extends the trip' : null, addon.status === 'draft' ? 'not on sale until it’s active' : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </label>
                  {l && (
                    <div className="mt-3 grid gap-3 pl-[30px]">
                      <div className="grid grid-cols-3 items-end gap-3 max-[600px]:grid-cols-1">
                        <Field label="Price here">
                          <MoneyInput value={l.priceOverride} placeholder={String(addon.price.amount_cents / 100)} onChange={(e) => setLink(addon.id, { priceOverride: e.target.value })} className="py-2" />
                        </Field>
                        <Field label="Most per booking">
                          <Input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            value={l.maxQuantity}
                            placeholder={addon.maxQuantity === null ? 'No limit' : String(addon.maxQuantity)}
                            onChange={(e) => setLink(addon.id, { maxQuantity: e.target.value })}
                            className="py-2"
                          />
                        </Field>
                        <Field label="Notice · hours">
                          <Input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={l.leadHours}
                            placeholder={String(Math.round(hoursOwn * 100) / 100)}
                            onChange={(e) => setLink(addon.id, { leadHours: e.target.value })}
                            className="py-2"
                          />
                        </Field>
                      </div>
                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                        <label className="flex items-center gap-2 text-[13px] text-ink-soft">
                          <input type="checkbox" checked={l.required} onChange={(e) => setLink(addon.id, { required: e.target.checked })} className="size-4 accent-accent" />
                          Required
                        </label>
                        <label className="flex items-center gap-2 text-[13px] text-ink-soft">
                          <input
                            type="checkbox"
                            checked={l.required || l.preselected}
                            disabled={l.required}
                            onChange={(e) => setLink(addon.id, { preselected: e.target.checked })}
                            className="size-4 accent-accent"
                          />
                          Ticked to start with
                        </label>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {canStore('tourTypeDocuments') && (
        <section className="grid gap-2.5">
          <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Documents</h3>
          <div className="grid grid-cols-2 gap-2.5 max-[600px]:grid-cols-1">
            <Checkbox
              label="Charter agreement"
              description="Signed by the lead guest before the trip."
              checked={d.documents.agreement}
              onChange={(e) => set({ documents: { ...d.documents, agreement: e.target.checked } })}
            />
            <Checkbox
              label="Guest waiver"
              description="Signed by every guest before check-in."
              checked={d.documents.waiver}
              onChange={(e) => set({ documents: { ...d.documents, waiver: e.target.checked } })}
            />
            <Checkbox
              label="Safety briefing"
              description="Sent to every guest before the trip; the captain reads it at boarding."
              checked={Boolean(d.documents.briefing)}
              onChange={(e) => set({ documents: { ...d.documents, briefing: e.target.checked } })}
            />
          </div>
          <p className="text-xs text-muted">
            Changes apply to new bookings. A booking keeps the documents it was sold with. The wording of each is in{' '}
            <Link to="/documents" className="font-medium text-accent hover:underline">
              Documents
            </Link>
            .
          </p>
        </section>
      )}

      {!canStore('tourTypeDocuments') && <LinkedDocuments state={state} experienceId={experience.id} />}

      {canStore('bookingQuestions') && (
        <section className="grid gap-3">
          <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Booking questions</h3>
          <QuestionBuilder questions={d.questions} onChange={(questions) => set({ questions })} canEdit={canEdit} />
        </section>
      )}
    </>
  )
}

/**
 * Connected: the documents this tour type asks for. They're linked on the
 * booking service one by one, so they're changed in Documents, not saved
 * with this tab.
 *
 * @param {{ state: import('../../../../../api/store').WorkspaceState, experienceId: string }} props
 */
function LinkedDocuments({ state, experienceId }) {
  const linked = state.documentTemplates.filter((t) => isRequired(state, { id: experienceId, documents: {} }, t))
  return (
    <section className="grid gap-2.5">
      <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Documents</h3>
      {linked.length ? (
        <ul className="flex flex-wrap gap-2">
          {linked.map((t) => (
            <li key={t.id} className="rounded-full bg-accent-wash/60 px-3 py-1.5 text-[13px] text-ink">
              {t.name}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-muted">It asks for no documents.</p>
      )}
      <p className="text-xs text-muted">
        Guests are sent these with each new booking. Change which in{' '}
        <Link to="/documents/requirements" className="font-medium text-accent hover:underline">
          Documents · By tour type
        </Link>
        .
      </p>
    </section>
  )
}
