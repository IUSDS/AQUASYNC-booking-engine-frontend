import { useState } from 'react'
import { Field, Input, Select } from '../../../../../ui/Field'
import { Button } from '../../../../../ui/Button'
import { Icon } from '../../../../../ui/Icon'
import { QUESTION_TYPES } from '../../../../../domain/experiences'
import { cx } from '../../../../../lib/cx'

/**
 * @typedef {{ id: string, label: string, type: string, options: string[], required: boolean, perGuest: boolean }} QuestionRow
 */

/**
 * Booking questions, built like a form rather than a schema (PRD Screen 7
 * design note): write the question, pick the kind of answer, say whether it's
 * required and whether each guest answers it — and see it, beside, the way
 * the customer will.
 *
 * @param {{ questions: QuestionRow[], onChange: (next: QuestionRow[]) => void, canEdit: boolean }} props
 */
export function QuestionBuilder({ questions, onChange, canEdit }) {
  const update = (/** @type {number} */ i, /** @type {Partial<QuestionRow>} */ patch) =>
    onChange(questions.map((q, j) => (j === i ? { ...q, ...patch } : q)))
  const move = (/** @type {number} */ from, /** @type {number} */ to) => {
    if (to < 0 || to >= questions.length) return
    const next = [...questions]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    onChange(next)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-start gap-5 max-[1100px]:grid-cols-1">
      <div className="grid gap-3">
        {questions.length === 0 && (
          <p className="rounded-xl bg-white/60 px-4 py-3 text-[13px] text-muted">No questions — guests are only asked for their names at checkout.</p>
        )}
        <ol className="grid gap-3">
          {questions.map((q, i) => (
            <li key={q.id || `new-${i}`} className="grid gap-3 rounded-2xl border border-field-line bg-white/75 p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_150px] gap-3 max-[600px]:grid-cols-1">
                <Field label={`Question ${i + 1}`}>
                  <Input value={q.label} onChange={(e) => update(i, { label: e.target.value })} placeholder="e.g. Any allergies we should know about?" />
                </Field>
                <Field label="Answer">
                  <Select value={q.type} onChange={(e) => update(i, { type: e.target.value, options: e.target.value === 'choice' && !q.options.length ? ['', ''] : q.options })}>
                    {Object.entries(QUESTION_TYPES).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </Select>
                </Field>
              </div>

              {q.type === 'choice' && <ChoiceOptions options={q.options} onChange={(options) => update(i, { options })} canEdit={canEdit} label={q.label} />}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <label className="flex items-center gap-2 text-[13px] text-ink-soft">
                  <input type="checkbox" checked={q.required} onChange={(e) => update(i, { required: e.target.checked })} className="size-4 accent-accent" />
                  Required before confirmation
                </label>
                <label className="flex items-center gap-2 text-[13px] text-ink-soft">
                  <input type="checkbox" checked={q.perGuest} onChange={(e) => update(i, { perGuest: e.target.checked })} className="size-4 accent-accent" />
                  Ask each guest
                </label>
                {canEdit && (
                  <span className="ml-auto flex gap-1">
                    <SmallButton label={`Move question ${i + 1} up`} onClick={() => move(i, i - 1)} disabled={i === 0}>↑</SmallButton>
                    <SmallButton label={`Move question ${i + 1} down`} onClick={() => move(i, i + 1)} disabled={i === questions.length - 1}>↓</SmallButton>
                    <SmallButton label={`Remove question ${i + 1}`} onClick={() => onChange(questions.filter((_, j) => j !== i))}>
                      <Icon name="close" size={13} />
                    </SmallButton>
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
        {canEdit && (
          <Button
            size="small"
            className="justify-self-start"
            onClick={() => onChange([...questions, { id: '', label: '', type: 'text', options: [], required: false, perGuest: false }])}
          >
            <Icon name="plus" size={14} />
            Add a question
          </Button>
        )}
        <p className="text-xs leading-relaxed text-muted">
          Answers appear on the booking, the manifest and the crew brief. Removing a question a booking has already answered keeps that answer on the booking.
        </p>
      </div>

      <aside className="sticky top-6 rounded-2xl bg-[#f6f8fb] p-5 max-[1100px]:static" aria-label="What the customer sees">
        <p className="mb-4 text-xs font-semibold tracking-[1.2px] text-muted uppercase">What the customer sees</p>
        {questions.filter((q) => q.label.trim()).length === 0 ? (
          <p className="text-[13px] text-muted">Questions appear here as you write them.</p>
        ) : (
          <div className="grid gap-4" inert>
            {questions
              .filter((q) => q.label.trim())
              .map((q, i) => (
                <PreviewQuestion key={q.id || `p-${i}`} q={q} />
              ))}
          </div>
        )}
      </aside>
    </div>
  )
}

/** @param {{ options: string[], onChange: (next: string[]) => void, canEdit: boolean, label: string }} props */
function ChoiceOptions({ options, onChange, canEdit, label }) {
  const [adding, setAdding] = useState('')
  const add = () => {
    if (!adding.trim()) return
    onChange([...options.filter((o) => o.trim()), adding.trim()])
    setAdding('')
  }
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Options</legend>
      <ul className="grid gap-2">
        {options.map((o, i) => (
          <li key={i} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full border border-hairline" />
            <Input aria-label={`${label || 'Question'} option ${i + 1}`} value={o} onChange={(e) => onChange(options.map((x, j) => (j === i ? e.target.value : x)))} className="py-2" />
            {canEdit && (
              <SmallButton label={`Remove option ${i + 1}`} onClick={() => onChange(options.filter((_, j) => j !== i))}>
                <Icon name="close" size={13} />
              </SmallButton>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <div className="mt-2 flex items-center gap-2 pl-[22px]">
          <Input
            aria-label="New option"
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
            placeholder="Add an option"
            className="py-2"
          />
          <Button size="small" onClick={add} disabled={!adding.trim()}>Add</Button>
        </div>
      )}
    </fieldset>
  )
}

/** @param {{ q: QuestionRow }} props */
function PreviewQuestion({ q }) {
  const label = (
    <>
      {q.label}
      {q.required && <span className="ml-1 text-status-critical-fg">*</span>}
    </>
  )
  const control =
    q.type === 'choice' ? (
      <Select value="" onChange={() => {}}>
        <option value="">Choose…</option>
        {q.options.filter((o) => o.trim()).map((o) => (
          <option key={o}>{o}</option>
        ))}
      </Select>
    ) : q.type === 'yes_no' ? (
      <div className="flex gap-2">
        {['Yes', 'No'].map((o) => (
          <span key={o} className="rounded-full border border-field-line bg-white px-4 py-2 text-sm text-ink-soft">{o}</span>
        ))}
      </div>
    ) : (
      <Input type={q.type === 'number' ? 'number' : q.type === 'date' ? 'date' : 'text'} value="" onChange={() => {}} placeholder={q.type === 'text' ? 'Type your answer' : undefined} />
    )
  return (
    <div className={cx('grid gap-1.5', q.perGuest && 'rounded-xl border border-dashed border-hairline p-3')}>
      <span className="text-[13px] font-medium text-ink-soft">{label}</span>
      {control}
      {q.perGuest && <span className="text-xs text-muted">Asked for each guest — Guest 1, Guest 2…</span>}
    </div>
  )
}

/** @param {{ label: string, onClick: () => void, disabled?: boolean, children: import('react').ReactNode }} props */
function SmallButton({ label, onClick, disabled, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid size-8 shrink-0 place-items-center rounded-full text-sm text-muted transition hover:bg-accent-wash hover:text-ink disabled:opacity-35"
    >
      {children}
    </button>
  )
}
