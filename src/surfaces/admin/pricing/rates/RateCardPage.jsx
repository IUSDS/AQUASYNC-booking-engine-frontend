import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { TextLink } from '../../../../ui/TextLink'
import { Field, Input, Textarea } from '../../../../ui/Field'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { StaleNotice } from '../../../../ui/StaleNotice'
import { DeleteDialog } from '../../../../ui/DeleteDialog'
import { StatusBadge } from '../../../../components/StatusBadge'
import { AuditTimeline } from '../../../../components/AuditTimeline'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { lookup } from '../../../../domain/bookings'
import { priceLabel } from '../../../../domain/experiences'
import { formatDate, formatDateTime } from '../../../../domain/time'
import { CARD_STATUS, SPECIFICITY, apiPricing, cardLabel, cardOfferings, cardWindowNoun, dayBefore, describeEntry, specificity, validityLabel } from '../../../../domain/rates'
import { bookingsInCardDates, scopeName } from '../../../../domain/pricingViews'
import { archiveRateCard, discardRateCard, draftNextVersion, saveRateCard } from '../../../../api/rateCards'
import { canStore } from '../../../../api/source'
import { actorName } from '../../../../api/audit'
import { getState } from '../../../../api/store'
import { NewCardDialog } from './NewCardDialog'
import { SpecificityLadder } from './SpecificityLadder'
import { EntryDialog } from './EntryDialog'
import { CostPreview } from './CostPreview'
import { EndCardDialog, PublishCardDialog } from './CardDialogs'
import { cx } from '../../../../lib/cx'

/**
 * A rate card (PRD §11.3 Screen 15): its rules, most specific first so the
 * list reads as precedence; the ladder that decides between them; and a live
 * "What would this cost?" priced from the card as it's being edited.
 *
 * Drafts are edited here and published when ready. A published card is never
 * changed in place — the next version is drafted from it, and replaces it on
 * publishing. Bookings already made keep the prices they were sold at.
 *
 * Connected, cards have no versions: a card is replaced by a copy, and a rule
 * the booking service holds can be changed but not removed.
 */
export function RateCardPage() {
  const { cardId = '' } = useParams()
  return <RateCardEditor key={cardId} cardId={cardId} />
}

/** @param {import('../../../../domain/rates').RateCard} c */
const cardDraft = (c) => ({ name: c.name, validFrom: c.validFrom, validTo: c.validTo ?? '', note: c.note, entries: structuredClone(c.entries) })

/** @param {{ cardId: string }} props */
function RateCardEditor({ cardId }) {
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const card = state.rateCards.find((c) => c.id === cardId)
  const [base, setBase] = useState(() => (card ? { at: card.updatedAt, values: cardDraft(card) } : null))
  const [draft, setDraft] = useState(() => base?.values ?? null)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [dialog, setDialog] = useState(
    /** @type {{ kind: 'entry', entry: import('../../../../domain/rates').RateEntry | null } | { kind: 'publish' | 'archive' | 'discard' | 'copy' } | { kind: 'end', card: import('../../../../domain/rates').RateCard, suggested?: string } | null} */ (null),
  )
  const [saving, setSaving] = useState(false)
  const versioned = canStore('cardVersions')
  const api = apiPricing()

  if (!card || !base || !draft) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="money" title="No rate card here" action={<TextLink to="/pricing">Back to rate cards</TextLink>}>
          It may have been a draft that was discarded, or the link is from another workspace.
        </EmptyState>
      </Panel>
    )
  }

  const l = lookup(state)
  const editable = card.status === 'draft'
  const dirty = editable && JSON.stringify(draft) !== JSON.stringify(base.values)
  const stale = editable && card.updatedAt !== base.at
  const lastChange = card.audit.filter((e) => e.at > base.at).at(-1)
  const experience =
    card.scope.kind === 'experience' ? (l.experiences.get(card.scope.id) ?? null) : (l.resolvedOfferings.get(card.scope.id)?.experience ?? null)
  const offerings = cardOfferings(state, card)
    .map((o) => l.resolvedOfferings.get(o.id))
    .filter((o) => o !== undefined)
  const working = editable ? { ...card, ...draft, validTo: draft.validTo || null } : card
  const ordered = [...working.entries].sort((a, b) => {
    const x = specificity(state.seasons, a)
    const y = specificity(state.seasons, b)
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i]
    return 0
  })
  const versions = state.rateCards.filter((c) => c.lineage === card.lineage).sort((a, b) => b.version - a.version)
  const pendingDraft = versions.find((c) => c.status === 'draft' && c.id !== card.id)
  const replaced = versions.find((c) => c.status === 'published' && c.id !== card.id)
  const kept = bookingsInCardDates(state, working)
  const timing = card.status !== 'published' ? null : card.validTo && card.validTo < state.workspace.today ? 'Ended' : card.validFrom > state.workspace.today ? 'Starts later' : 'In force'

  const set = (/** @type {Partial<typeof draft>} */ patch) => {
    setDraft({ ...draft, ...patch })
    setError(null)
  }
  const loadLatest = () => {
    const values = cardDraft(card)
    setBase({ at: card.updatedAt, values })
    setDraft(values)
    setError(null)
  }
  /** The card as the store holds it right now — after an async save, not this render's copy. */
  const getLatest = () => getState().rateCards.find((c) => c.id === cardId) ?? null
  const loadLatestNow = () => {
    const latest = getLatest()
    if (!latest) return
    const values = cardDraft(latest)
    setBase({ at: latest.updatedAt, values })
    setDraft(values)
  }
  const save = async () => {
    setSaving(true)
    const result = await saveRateCard(card.id, { ...draft, validTo: draft.validTo || null }, base.at)
    setSaving(false)
    if (!result.ok) {
      // Part of it saved: the editor starts again from what the booking service holds.
      if (result.discard) loadLatestNow()
      return setError(result.error)
    }
    const saved = getLatest()
    setBase({ at: result.updatedAt ?? card.updatedAt, values: saved ? cardDraft(saved) : draft })
    setDraft(saved ? cardDraft(saved) : draft)
    toast('Draft saved')
  }
  const nextVersion = () => {
    if (!versioned) return setDialog({ kind: 'copy' })
    const result = draftNextVersion(card.id)
    if (!result.ok) return toast(result.error)
    navigate(`/pricing/rate-cards/${result.id}`)
  }
  const done = (/** @type {string} */ message) => {
    setDialog(null)
    toast(message)
  }

  return (
    <>
      <Link to="/pricing" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Rate cards
      </Link>

      <PageHeader
        className="mt-4"
        eyebrow={`Rate card · ${card.scope.kind === 'experience' ? 'tour-type default' : 'one offering'}`}
        title={card.name}
        sub={`${scopeName(state, card.scope)} · departures ${validityLabel(working).replace(/^From /, 'from ')}`}
        actions={
          editable ? (
            <>
              <Button onClick={() => setDialog({ kind: 'discard' })}>{versioned ? 'Discard draft' : 'Delete draft'}</Button>
              <Button variant="primary" disabled={dirty || stale} onClick={() => setDialog({ kind: 'publish' })} title={dirty ? 'Save the draft first' : undefined}>
                {versioned ? `Publish v${card.version}` : 'Publish card'}
              </Button>
            </>
          ) : card.status === 'published' ? (
            <>
              <Button onClick={() => setDialog({ kind: 'archive' })}>Archive</Button>
              <Button onClick={() => setDialog({ kind: 'end', card })}>End early</Button>
              <Button variant="primary" onClick={nextVersion}>
                {!versioned ? 'Copy into a new draft' : pendingDraft ? `Open draft v${pendingDraft.version}` : `Draft v${Math.max(...versions.map((v) => v.version)) + 1}`}
              </Button>
            </>
          ) : (
            <Button onClick={nextVersion}>{!versioned ? 'Copy into a new draft' : pendingDraft ? `Open draft v${pendingDraft.version}` : 'Draft a new version from this'}</Button>
          )
        }
      >
        <div className="mt-4 flex flex-wrap gap-1.5">
          <StatusBadge status={CARD_STATUS[card.status].label} />
          {timing && <StatusBadge status={timing} />}
          {versioned && <StatusBadge status={`Version ${card.version}`} />}
        </div>
      </PageHeader>

      {versioned && versions.length > 1 && (
        <nav aria-label="Versions" className="mb-5 flex flex-wrap gap-2">
          {versions.map((v) => (
            <Link
              key={v.id}
              to={`/pricing/rate-cards/${v.id}`}
              aria-current={v.id === card.id ? 'page' : undefined}
              className={cx(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
                v.id === card.id ? 'bg-tab-selected text-tab-selected-fg' : 'bg-white/70 text-ink-soft ring-1 ring-line-soft hover:bg-white',
              )}
            >
              v{v.version} · {CARD_STATUS[v.status].label}
            </Link>
          ))}
        </nav>
      )}

      {stale && (
        <StaleNotice
          className="mb-5"
          thing="draft"
          change={lastChange ? { actor: lastChange.actor, when: formatDateTime(lastChange.at, state.workspace.timezone, 'medium') } : null}
          you={actorName(state)}
          dirty={dirty}
          onLoad={loadLatest}
        />
      )}

      {editable ? (
        <Notice className="mb-5" title="A draft — nothing sells at it">
          {replaced
            ? `Publishing replaces v${replaced.version} for departures ${validityLabel(working).replace(/^From /, 'from ')}.`
            : `Publishing puts it in force for ${cardWindowNoun()} ${validityLabel(working).replace(/^From /, 'from ')}.`}{' '}
          {kept.length
            ? `The ${kept.length} booking${kept.length === 1 ? '' : 's'} already made for those dates keep${kept.length === 1 ? 's' : ''} the price${kept.length === 1 ? '' : 's'} ${kept.length === 1 ? 'it was' : 'they were'} sold at.`
            : 'Bookings already made never change.'}
        </Notice>
      ) : (
        <Notice className="mb-5" title={card.status === 'published' ? 'Published cards aren’t edited' : CARD_STATUS[card.status].label}>
          {card.status === 'published'
            ? versioned
              ? `Published ${card.publishedAt ? formatDate(card.publishedAt, state.workspace.timezone, 'medium') : ''} by ${card.publishedBy}. To change a price, draft the next version — it replaces this one when you publish it. Bookings already made keep their prices.`
              : `Published ${card.publishedAt ? formatDate(card.publishedAt, state.workspace.timezone, 'medium') : ''}. To change a price, copy it into a new draft, end this one the day before the copy starts, and publish the copy. Bookings already made keep their prices.`
            : CARD_STATUS[card.status].description}
        </Notice>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-5 max-[1100px]:grid-cols-1">
        <div className="min-w-0">
          {editable && (
            <Panel>
              <PanelHead title="Card" sub={api ? 'Its name and the dates it sells.' : 'Its name and the departures it prices.'} />
              <PanelBody className="grid grid-cols-3 gap-4 max-[900px]:grid-cols-1 max-[600px]:px-4">
                <Field label="Name" required>
                  <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} />
                </Field>
                <Field label={api ? 'Sells from' : 'First departure'} required hint={api ? 'The booking date.' : undefined}>
                  <Input type="date" value={draft.validFrom} onChange={(e) => set({ validFrom: e.target.value })} />
                </Field>
                <Field label={api ? 'Sells until' : 'Last departure'} hint="Blank: until replaced">
                  <Input type="date" value={draft.validTo} min={draft.validFrom} onChange={(e) => set({ validTo: e.target.value })} />
                </Field>
                {versioned && (
                  <Field label="Note for staff" className="col-span-3 max-[900px]:col-span-1">
                    <Textarea rows={2} value={draft.note} onChange={(e) => set({ note: e.target.value })} />
                  </Field>
                )}
              </PanelBody>
            </Panel>
          )}

          <Panel>
            <PanelHead
              title="Rules"
              sub={api ? 'Most specific first — the order they win in. A departure no rule covers has no price.' : 'Most specific first — the order they win in. A departure no rule covers sells at the base rate.'}
              action={
                editable && (
                  <Button size="small" variant="primary" onClick={() => setDialog({ kind: 'entry', entry: null })}>
                    <Icon name="plus" size={15} />
                    Add rule
                  </Button>
                )
              }
            />
            {ordered.length ? (
              <ul className="divide-y divide-line-soft/70">
                {ordered.map((e) => {
                  const words = describeEntry(state, e, experience)
                  return (
                    <li key={e.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-[25px] py-4 max-[600px]:px-4">
                      <div className="min-w-0 flex-1 basis-[300px]">
                        <p className="font-medium text-ink">{e.label || words.covers}</p>
                        <p className="mt-0.5 text-[13px] text-muted">{words.covers}</p>
                        <p className="mt-2 flex flex-wrap gap-1">
                          {SPECIFICITY.map((r) => {
                            const used = r.key === 'variant' ? e.variantId : r.key === 'season' ? e.seasonId : r.key === 'days' ? e.days : r.key === 'lead' ? e.lead : e.party
                            return (
                              <span
                                key={r.key}
                                className={cx('rounded-full px-2 py-0.5 text-[11px]', used ? 'bg-accent-wash text-accent' : 'bg-transparent text-faint ring-1 ring-line-soft')}
                              >
                                {r.label}
                              </span>
                            )
                          })}
                        </p>
                      </div>
                      <p className={cx('shrink-0 text-right text-sm font-medium tabular-nums', e.price.type === 'adjust' && e.price.percent < 0 ? 'text-[#2f7a55]' : 'text-ink')}>
                        {words.price}
                      </p>
                      {editable && (
                        <span className="flex shrink-0 gap-1.5">
                          <Button size="small" onClick={() => setDialog({ kind: 'entry', entry: e })}>
                            Edit
                          </Button>
                          {/* A rule on a draft card goes when the draft is saved — connected, the API deletes it then. */}
                          <Button size="small" onClick={() => set({ entries: draft.entries.filter((x) => x.id !== e.id) })} aria-label={`Remove ${e.label || words.covers}`}>
                            Remove
                          </Button>
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <EmptyState
                icon="money"
                title="No rules yet"
                action={editable ? <Button onClick={() => setDialog({ kind: 'entry', entry: null })}>Add the first rule</Button> : undefined}
              >
                {api ? 'Add at least one rule — a card with none prices nothing, and can’t be published.' : 'Every departure this card covers sells at its offering’s base rate.'}
              </EmptyState>
            )}
            {editable && (dirty || error) && (
              <div className="sticky bottom-0 z-10 border-t border-line-soft/70 bg-[#f8fafd]/95 px-[25px] py-4 backdrop-blur max-[600px]:px-4">
                {error && <Notice tone="critical" className="mb-3">{error}</Notice>}
                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <p className="mr-auto text-xs text-muted" aria-live="polite">
                    {dirty ? 'Unsaved changes — publish is available once they’re saved' : 'All changes saved'}
                  </p>
                  {dirty && (
                    <Button
                      onClick={() => {
                        setDraft(base.values)
                        setError(null)
                      }}
                    >
                      Discard changes
                    </Button>
                  )}
                  <Button variant="primary" disabled={!dirty || stale || saving} onClick={save}>
                    {saving ? 'Saving…' : 'Save draft'}
                  </Button>
                </div>
              </div>
            )}
          </Panel>

          <CostPreview
            state={state}
            card={working}
            offerings={offerings}
            sub={editable ? 'Priced from this draft as it stands, unsaved changes included.' : 'Priced from this version.'}
          />
        </div>

        <aside className="grid gap-5">
          <Panel className="mb-0">
            <PanelHead title="Most specific wins" />
            <PanelBody>
              <SpecificityLadder entries={working.entries} />
            </PanelBody>
          </Panel>
          {!api && (
            <Panel className="mb-0">
              <PanelHead title="Prices" sub={card.scope.kind === 'experience' ? 'Each offering’s own base rate, moved by the rules.' : undefined} />
              <ul className="divide-y divide-line-soft/70 text-[13px]">
                {offerings.length ? (
                  offerings.map((o) => (
                    <li key={o.id} className="flex items-baseline justify-between gap-3 px-[25px] py-3 max-[600px]:px-4">
                      <Link to={`/offerings/${o.id}`} className="min-w-0 truncate font-medium hover:text-accent hover:underline">
                        {o.yacht.name}
                      </Link>
                      <span className="shrink-0 text-muted">{priceLabel(o.price.amount, o.experience)}</span>
                    </li>
                  ))
                ) : (
                  <li className="px-[25px] py-3 text-muted">No offering runs this yet.</li>
                )}
              </ul>
            </Panel>
          )}
          {versioned && (
            <Panel className="mb-0">
              <PanelHead title="History" />
              <PanelBody>
                <AuditTimeline events={card.audit} timeZone={state.workspace.timezone} />
              </PanelBody>
            </Panel>
          )}
        </aside>
      </div>

      {dialog?.kind === 'entry' && (
        <EntryDialog
          state={state}
          experience={experience}
          offerings={offerings}
          entries={draft.entries}
          entry={dialog.entry}
          saved={dialog.entry ? (card.entries.find((x) => x.id === dialog.entry?.id) ?? null) : null}
          onClose={() => setDialog(null)}
          onSave={(entry) => {
            const exists = draft.entries.some((x) => x.id === entry.id)
            set({ entries: exists ? draft.entries.map((x) => (x.id === entry.id ? entry : x)) : [...draft.entries, entry] })
            setDialog(null)
          }}
        />
      )}
      {dialog?.kind === 'publish' && (
        <PublishCardDialog
          state={state}
          card={card}
          experience={experience}
          onClose={() => setDialog(null)}
          onDone={done}
          onEndOther={(other) => setDialog({ kind: 'end', card: other, suggested: dayBefore(card.validFrom) })}
        />
      )}
      {dialog?.kind === 'copy' && (
        <NewCardDialog
          state={state}
          copyOf={card}
          onClose={() => setDialog(null)}
          onDone={(id, warning) => {
            setDialog(null)
            toast(warning ? `Copy created as a draft · ${warning}` : 'Copy created as a draft')
            navigate(`/pricing/rate-cards/${id}`)
          }}
        />
      )}
      {dialog?.kind === 'end' && <EndCardDialog state={state} card={dialog.card} suggested={dialog.suggested ?? null} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'archive' && (
        <ReasonDialog
          title={`Archive ${cardLabel(card)}?`}
          notice={
            api
              ? `${scopeName(state, card.scope)} falls back to ${card.scope.kind === 'offering' ? 'its tour type’s card' : 'no card'} for bookings made from now. Bookings already made keep their prices.`
              : `${scopeName(state, card.scope)} falls back to ${card.scope.kind === 'offering' ? 'its tour type’s card, or' : ''} the base rate for departures not yet booked. Bookings already made keep their prices.`
          }
          tone="warning"
          label="Why is it withdrawn?"
          confirmLabel="Archive card"
          confirmVariant="destructive"
          askReason={versioned}
          onConfirm={(reason) => archiveRateCard(card.id, { reason })}
          onClose={() => setDialog(null)}
          onDone={() => done(`${card.name} archived`)}
        />
      )}
      {dialog?.kind === 'discard' && (
        <DeleteDialog
          title={`${versioned ? 'Discard' : 'Delete'} ${cardLabel(card)}?`}
          description="A draft never priced a booking, so nothing else changes."
          confirmLabel={versioned ? 'Discard draft' : 'Delete draft'}
          onConfirm={() => discardRateCard(card.id)}
          onClose={() => setDialog(null)}
          onDone={() => {
            toast(versioned ? 'Draft discarded' : 'Draft deleted')
            navigate(replaced ? `/pricing/rate-cards/${replaced.id}` : '/pricing')
          }}
          instead={
            versioned
              ? null
              : {
                  label: 'Archive it instead',
                  run: () => discardRateCard(card.id, { archive: true }),
                  done: () => {
                    toast('Draft archived')
                    navigate(replaced ? `/pricing/rate-cards/${replaced.id}` : '/pricing')
                  },
                }
          }
        >
          <p className="text-[13px] text-ink-soft">
            Its {card.entries.length} rule{card.entries.length === 1 ? '' : 's'} go with it.{' '}
            {versioned ? 'Published versions stay as they are.' : 'If a quote was ever priced from it, the booking service keeps it — archive it then, and it never prices anything again.'}
          </p>
        </DeleteDialog>
      )}
    </>
  )
}
