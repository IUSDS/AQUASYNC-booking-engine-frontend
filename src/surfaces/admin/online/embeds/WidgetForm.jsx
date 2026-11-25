import { useId } from 'react'
import { FieldGroup } from '../../../../ui/FormPanel'
import { Checkbox, ChoiceCards, Field, Input, Select, Textarea } from '../../../../ui/Field'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { itemsOf } from '../../../../domain/embeds'
import { BUTTON_STYLES, QUESTION_TYPES, WIDGET_TYPES, categoryKey, categoryLabel, questionId } from '../../../../domain/widgets'
import { cx } from '../../../../lib/cx'

/**
 * A widget's setup, section by section: what it is, what it shows, how it
 * looks and behaves, the questions its checkout asks, and the websites that
 * may show it. Every limit is the booking service's own.
 *
 * @typedef {import('./widgetDraft').WidgetDraft} WidgetDraft
 * @param {{ state: import('../../../../api/store').WorkspaceState, draft: WidgetDraft, setDraft: (fn: (d: WidgetDraft) => WidgetDraft) => void }} props
 */
export function WidgetForm({ state, draft, setDraft }) {
  const items = itemsOf(state)
  const regions = state.regions.filter((r) => r.status === 'active')
  /** @param {Partial<WidgetDraft['settings']>} patch */
  const setSettings = (patch) => setDraft((d) => ({ ...d, settings: { ...d.settings, ...patch } }))
  /** @param {Partial<WidgetDraft['branding']>} patch */
  const setBranding = (patch) => setDraft((d) => ({ ...d, branding: { ...d.branding, ...patch } }))

  // The kinds of trip the widget can show — what a category can be renamed for.
  const shown = draft.chosen ? items.filter((i) => draft.offeringIds.includes(i.id)) : items.filter((i) => i.online)
  const keys = [...new Set(shown.map((i) => categoryKey(i.offering.experience.family)))]
  const questions = draft.settings.bookingQuestions

  /** @param {number} index @param {Partial<WidgetDraft['settings']['bookingQuestions'][number]>} patch */
  const setQuestion = (index, patch) =>
    setSettings({
      bookingQuestions: questions.map((q, i) => {
        if (i !== index) return q
        const next = { ...q, ...patch }
        // A question not yet saved takes its answer key from its label; once saved, the key stays put.
        if (q.fresh && patch.label !== undefined) next.id = questionId(patch.label, questions.filter((_, j) => j !== index).map((x) => x.id))
        return next
      }),
    })

  /** @param {number} from @param {number} to */
  const moveItem = (from, to) =>
    setDraft((d) => {
      const ids = [...d.offeringIds]
      const [moved] = ids.splice(from, 1)
      ids.splice(to, 0, moved)
      return { ...d, offeringIds: ids }
    })

  return (
    <>
      <FieldGroup title="The widget">
        <Field label="Name" required hint="For you — guests don’t see it." className="col-span-3 max-[1100px]:col-span-2 max-[600px]:col-span-1">
          <Input value={draft.name} maxLength={120} placeholder="e.g. Homepage booking grid" onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
        </Field>
        <div className="col-span-3 max-[1100px]:col-span-2 max-[600px]:col-span-1">
          <ChoiceCards
            legend="Type"
            name="widget-type"
            value={draft.type}
            onChange={(v) => setDraft((d) => ({ ...d, type: /** @type {WidgetDraft['type']} */ (v) }))}
            options={Object.entries(WIDGET_TYPES).map(([value, t]) => ({ value, label: t.label, description: t.hint }))}
          />
        </div>
      </FieldGroup>

      <FieldGroup title="What it shows" sub="Only items guests can book online appear; one taken off sale disappears from the widget until it’s back.">
        <div className="col-span-3 max-[1100px]:col-span-2 max-[600px]:col-span-1">
          <ChoiceCards
            legend="Items"
            name="widget-items"
            columns={2}
            value={draft.chosen ? 'chosen' : 'all'}
            onChange={(v) => setDraft((d) => ({ ...d, chosen: v === 'chosen' }))}
            options={[
              { value: 'all', label: 'Everything on sale', description: 'New items appear by themselves.' },
              { value: 'chosen', label: 'Only the items I choose', description: 'In the order you set.' },
            ]}
          />
        </div>
        {draft.chosen && (
          <fieldset className="col-span-3 max-[1100px]:col-span-2 max-[600px]:col-span-1">
            <legend className="mb-2 text-[13px] font-medium text-ink-soft">
              Items <span className="font-normal text-muted">· {draft.offeringIds.length} chosen</span>
            </legend>
            <ul className="grid max-h-[340px] gap-1.5 overflow-y-auto rounded-[14px] border border-line bg-[#f6f8fc] p-2">
              {[...draft.offeringIds.map((id) => items.find((i) => i.id === id)).filter((i) => i !== undefined), ...items.filter((i) => !draft.offeringIds.includes(i.id))].map((item) => {
                const at = draft.offeringIds.indexOf(item.id)
                return (
                  <li key={item.id} className={cx('flex items-center gap-2.5 rounded-[10px] border border-line bg-white px-2.5 py-2 text-[13px]', at < 0 && 'opacity-80')}>
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-accent"
                      checked={at >= 0}
                      aria-label={`Show ${item.title}`}
                      onChange={(e) => setDraft((d) => ({ ...d, offeringIds: e.target.checked ? [...d.offeringIds, item.id] : d.offeringIds.filter((x) => x !== item.id) }))}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{item.title}</span>
                      <span className={cx('block text-[11.5px]', item.online ? 'text-muted' : 'text-status-warning-fg')}>{item.online ? `${item.yachtName} · ${item.length}` : `Not bookable online · ${item.offline}`}</span>
                    </span>
                    {at >= 0 && (
                      <span className="flex gap-1">
                        <button type="button" disabled={at === 0} aria-label={`Move ${item.title} up`} onClick={() => moveItem(at, at - 1)} className="grid size-7 place-items-center rounded-full text-muted hover:bg-accent-wash disabled:opacity-30">
                          <Icon name="chevronRight" size={13} className="-rotate-90" />
                        </button>
                        <button type="button" disabled={at === draft.offeringIds.length - 1} aria-label={`Move ${item.title} down`} onClick={() => moveItem(at, at + 1)} className="grid size-7 place-items-center rounded-full text-muted hover:bg-accent-wash disabled:opacity-30">
                          <Icon name="chevronRight" size={13} className="rotate-90" />
                        </button>
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </fieldset>
        )}
        <Field label="Start in" hint="Skips “Where would you like to sail?” and opens on one region.">
          <Select value={draft.settings.defaultRegionId ?? ''} onChange={(e) => setSettings({ defaultRegionId: e.target.value || null })}>
            <option value="">Let guests choose</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
      </FieldGroup>

      <FieldGroup title="Display and guests">
        <Field label="Button label" required hint={draft.type === 'book_button' ? 'The book button’s text.' : 'Used when this widget opens from a button.'}>
          <Input value={draft.settings.buttonLabel} maxLength={40} onChange={(e) => setSettings({ buttonLabel: e.target.value })} />
        </Field>
        <Field label="Cards per row" hint="On a wide screen; it narrows on a phone.">
          <Select value={String(draft.settings.columns)} onChange={(e) => setSettings({ columns: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
        </Field>
        <Field label="Frame height" hint="Pixels, 300–2400 — for the plain-HTML frame. The script sizes itself.">
          <Input type="number" min={300} max={2400} step={10} value={String(draft.settings.embedHeight)} onChange={(e) => setSettings({ embedHeight: Math.round(Number(e.target.value)) })} />
        </Field>
        <Checkbox label="Show prices" description="“From $1,900 per charter” on each card." checked={draft.settings.showPrices} onChange={(e) => setSettings({ showPrices: e.target.checked })} />
        <Checkbox label="Show descriptions" description="A few lines about each trip on its card." checked={draft.settings.showDescriptions} onChange={(e) => setSettings({ showDescriptions: e.target.checked })} />
        <Checkbox label="Children can come" description="Off: adults only." checked={draft.settings.allowChildren} onChange={(e) => setSettings({ allowChildren: e.target.checked })} />
        {draft.settings.allowChildren && (
          <Field label="Children up to age" hint="Shown beside the count — every guest is priced alike.">
            <Input type="number" min={0} max={17} value={String(draft.settings.childAgeLimit)} onChange={(e) => setSettings({ childAgeLimit: Math.round(Number(e.target.value)) })} />
          </Field>
        )}
      </FieldGroup>

      {keys.length > 0 && (
        <FieldGroup title="Category names" sub="What each kind of trip is called in this widget. Leave a name blank to use the usual one.">
          {keys.map((k) => (
            <Field key={k} label={categoryLabel(k, {})}>
              <Input
                value={draft.settings.categoryLabels[k] ?? ''}
                maxLength={40}
                placeholder={categoryLabel(k, {})}
                onChange={(e) => setSettings({ categoryLabels: { ...draft.settings.categoryLabels, [k]: e.target.value } })}
              />
            </Field>
          ))}
        </FieldGroup>
      )}

      <section>
        <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Questions at checkout</h3>
        <p className="mt-0.5 text-xs text-muted">Asked with the guest’s details — dietary needs, an occasion. Up to 15.</p>
        <ol className="mt-3 grid gap-3">
          {questions.map((q, i) => (
            <li key={`${q.id}-${i}`} className="grid gap-3 rounded-[16px] border border-line bg-[#f8fafd] p-4">
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] items-end gap-3 max-[700px]:grid-cols-1">
                <Field label={`Question ${i + 1}`} hint={`Answer key: ${q.id}`}>
                  <Input value={q.label} maxLength={120} placeholder="Celebrating anything?" onChange={(e) => setQuestion(i, { label: e.target.value })} />
                </Field>
                <Field label="Answer">
                  <Select value={q.type} onChange={(e) => setQuestion(i, { type: /** @type {any} */ (e.target.value), options: e.target.value === 'select' ? q.options : [] })}>
                    {Object.entries(QUESTION_TYPES).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Button size="small" aria-label={`Remove question ${i + 1}`} onClick={() => setSettings({ bookingQuestions: questions.filter((_, j) => j !== i) })}>
                  <Icon name="trash" size={14} />
                </Button>
              </div>
              {q.type === 'select' && (
                <Field label="Options" hint="One per line — at least two.">
                  <Textarea rows={3} value={q.options.join('\n')} onChange={(e) => setQuestion(i, { options: e.target.value.split('\n') })} />
                </Field>
              )}
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-end gap-3 max-[700px]:grid-cols-1">
                <Field label="Help text" hint="Optional, under the question.">
                  <Input value={q.helpText} maxLength={200} onChange={(e) => setQuestion(i, { helpText: e.target.value })} />
                </Field>
                <Checkbox label="Required" checked={q.required} onChange={(e) => setQuestion(i, { required: e.target.checked })} />
              </div>
            </li>
          ))}
        </ol>
        {questions.length < 15 && (
          <Button
            size="small"
            className="mt-3"
            onClick={() => setSettings({ bookingQuestions: [...questions, { id: questionId('question', questions.map((q) => q.id)), label: '', type: 'text', required: false, options: [], helpText: '', fresh: true }] })}
          >
            <Icon name="plus" size={14} />
            Add a question
          </Button>
        )}
      </section>

      <FieldGroup title="Branding" sub="The widget wears these instead of the platform’s. Leave a colour empty to keep the usual one.">
        <Field label="Brand name">
          <Input value={draft.branding.brandName} maxLength={100} onChange={(e) => setBranding({ brandName: e.target.value })} />
        </Field>
        <Field label="Logo" hint="A web address, https://…">
          <Input type="url" value={draft.branding.logoUrl} placeholder="https://kokomoyachts.example/logo.png" onChange={(e) => setBranding({ logoUrl: e.target.value })} />
        </Field>
        <Field label="Font" hint="A font your site already loads.">
          <Input value={draft.branding.fontFamily} placeholder="DM Sans" onChange={(e) => setBranding({ fontFamily: e.target.value })} />
        </Field>
        <ColorField label="Main colour" hint="Buttons and highlights." value={draft.branding.primaryColor} onChange={(v) => setBranding({ primaryColor: v })} />
        <ColorField label="Accent colour" value={draft.branding.accentColor} onChange={(v) => setBranding({ accentColor: v })} />
        <ColorField label="Text colour" value={draft.branding.textColor} onChange={(v) => setBranding({ textColor: v })} />
        <ColorField label="Background" hint="Behind the widget on its own page." value={draft.branding.backgroundColor} onChange={(v) => setBranding({ backgroundColor: v })} />
        <Field label="Corner radius" hint="0–32 pixels.">
          <Input type="number" min={0} max={32} value={draft.branding.cornerRadius === null ? '' : String(draft.branding.cornerRadius)} onChange={(e) => setBranding({ cornerRadius: e.target.value === '' ? null : Math.round(Number(e.target.value)) })} />
        </Field>
        <Field label="Buttons">
          <Select value={draft.branding.buttonStyle} onChange={(e) => setBranding({ buttonStyle: /** @type {any} */ (e.target.value) })}>
            <option value="">Platform default</option>
            {Object.entries(BUTTON_STYLES).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </FieldGroup>

      <FieldGroup title="Where it can appear">
        <Field label="Websites" hint="One per line, like https://kokomoyachts.com — https://*.example.com covers every subdomain. Leave empty to allow any website." className="col-span-2 max-[600px]:col-span-1">
          <Textarea rows={3} value={draft.originsText} placeholder={'https://kokomoyachts.com\nhttps://*.kokomoyachts.com'} onChange={(e) => setDraft((d) => ({ ...d, originsText: e.target.value }))} />
        </Field>
      </FieldGroup>
    </>
  )
}

/**
 * A colour as a picker and its hex — empty for the platform's.
 *
 * @param {{ label: string, hint?: string, value: string, onChange: (v: string) => void }} props
 */
function ColorField({ label, hint, value, onChange }) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-ink-soft">
        {label}
      </label>
      <span className="flex items-center gap-2">
        <input type="color" aria-label={`${label}: pick`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'} onChange={(e) => onChange(e.target.value)} className="h-[42px] w-12 shrink-0 cursor-pointer rounded-xl border border-field-line bg-white p-1" />
        <input
          id={id}
          value={value}
          placeholder="Platform default"
          maxLength={7}
          onChange={(e) => onChange(e.target.value.trim())}
          className="w-full min-w-0 rounded-xl border border-field-line bg-white/90 px-3 py-[11px] font-mono text-sm focus:border-accent focus:ring-3 focus:ring-accent/15 focus:outline-none"
        />
      </span>
      {hint && <p className="text-xs leading-relaxed text-muted">{hint}</p>}
    </div>
  )
}
