import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Textarea } from '../../../ui/Field'
import { BookingLink } from '../../../components/BookingLink'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { MAX_QUESTION, ask, readQuestions, runQuestion } from '../../../api/assistant'
import { cx } from '../../../lib/cx'
import { useReport } from '../reports/useReport'

/**
 * @typedef {import('../../../api/assistant').Answer} Answer
 * @typedef {{ id: number, question: string, key: string | null, answer: Answer | null, error: string | null }} Turn
 */

/**
 * The office assistant, down the right of whatever page is open: ready-made
 * questions about the day, and a box for any other. The page beside it stays
 * usable, and a booking it names opens over the page. The conversation lasts
 * until it's cleared or the console is reloaded; nothing keeps it.
 *
 * @param {{ open: boolean, onClose: () => void }} props
 */
export function AssistantPanel({ open, onClose }) {
  const state = useWorkspace()
  const { data, error, retry } = useReport(readQuestions, open ? {} : null)
  const offered = /** @type {{ questions: { key: string, title: string, question: string }[], canAsk: boolean } | null} */ (data)
  const [turns, setTurns] = useState(/** @type {Turn[]} */ ([]))
  const [text, setText] = useState('')
  const box = useRef(/** @type {HTMLElement | null} */ (null))
  const end = useRef(/** @type {HTMLDivElement | null} */ (null))
  const busy = turns.some((t) => !t.answer && !t.error)
  const references = new Set(state.bookings.map((b) => b.id))

  useEffect(() => {
    if (open) box.current?.focus()
  }, [open])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [turns])

  /** @param {{ question: string, key?: string | null }} q @param {number} [again] The turn to try again, else a new one. */
  const send = async ({ question, key = null }, again) => {
    if (busy || !question.trim()) return
    const id = again ?? (turns.at(-1)?.id ?? 0) + 1
    const history = turns
      .filter((t) => t.id < id && t.answer)
      .flatMap((t) => [
        { role: /** @type {const} */ ('user'), content: t.question },
        { role: /** @type {const} */ ('assistant'), content: asText(/** @type {Answer} */ (t.answer)) },
      ])
    const turn = { id, question: question.trim(), key, answer: null, error: null }
    setTurns(again ? turns.map((t) => (t.id === id ? turn : t)) : [...turns, turn])
    if (!again) setText('')
    const r = key ? await runQuestion(key) : await ask(question, history)
    // Cleared while it was answering: there's nothing left to put it on.
    setTurns((now) => now.map((t) => (t.id === id && t.question === turn.question ? { ...t, answer: r.ok ? r.answer : null, error: r.ok ? null : r.error } : t)))
  }

  if (!open) return null
  return (
    <aside
      ref={box}
      tabIndex={-1}
      aria-label="Assistant"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose()
      }}
      className="app-shell-surface fixed inset-y-0 right-0 z-40 flex w-[min(420px,100vw)] flex-col border-l border-line-soft shadow-[0_24px_60px_#35496733] outline-none print:hidden"
    >
      <header className="flex items-center justify-between gap-3 border-b border-line-soft/70 px-5 py-4">
        <h2 className="font-display text-[19px] font-medium tracking-[-0.4px]">Assistant</h2>
        <div className="flex items-center gap-1.5">
          {turns.length > 0 && (
            <Button size="small" onClick={() => setTurns([])} disabled={busy}>
              Clear
            </Button>
          )}
          <button type="button" onClick={onClose} aria-label="Close the assistant" className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-accent-wash">
            <Icon name="close" size={17} />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-5">
        {error ? (
          <div className="grid justify-items-start gap-3 text-[13px]">
            <p className="text-status-critical-fg">{error}</p>
            <Button size="small" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : !offered ? (
          <p className="text-[13px] text-muted">Opening…</p>
        ) : (
          <div className={cx(turns.length > 0 && 'mb-6')}>
            {!turns.length && <p className="mb-3 text-sm text-ink-soft">Ask about bookings, payments, crew or yachts. It reads your records and changes nothing.</p>}
            <ul className="flex flex-wrap gap-2" aria-label="Ready-made questions">
              {offered.questions.map((q) => (
                <li key={q.key}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => send({ question: q.question, key: q.key })}
                    className="rounded-full border border-accent/20 bg-accent-wash/60 px-3 py-1.5 text-left text-xs font-medium text-tab-selected-fg hover:bg-accent-wash disabled:opacity-60"
                  >
                    {q.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <ol className="grid gap-6" aria-label="Conversation" aria-live="polite">
          {turns.map((t) => (
            <li key={t.id} className="grid gap-3">
              <p className="ml-8 justify-self-end rounded-[16px] bg-deep px-4 py-2.5 text-sm whitespace-pre-line text-white">{t.question}</p>
              {t.answer ? (
                <AnswerBody answer={t.answer} references={references} onAsk={offered?.canAsk && !busy ? (question) => send({ question }) : null} />
              ) : t.error ? (
                <div className="grid justify-items-start gap-2 text-[13px]">
                  <p className="text-status-critical-fg">{t.error}</p>
                  <Button size="small" disabled={busy} onClick={() => send({ question: t.question, key: t.key }, t.id)}>
                    Try again
                  </Button>
                </div>
              ) : (
                <p className="text-[13px] text-muted">Reading your records…</p>
              )}
            </li>
          ))}
        </ol>
        <div ref={end} />
      </div>

      <form
        className="grid gap-2 border-t border-line-soft/70 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault()
          void send({ question: text })
        }}
      >
        {offered && !offered.canAsk ? (
          <p className="text-[13px] text-muted">Questions in your own words aren’t set up in the booking service yet.</p>
        ) : (
          <div className="flex items-end gap-2">
            <Textarea
              rows={2}
              value={text}
              maxLength={MAX_QUESTION}
              aria-label="Your question"
              placeholder="Which trips this week have no captain?"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
                e.preventDefault()
                void send({ question: text })
              }}
            />
            <Button variant="primary" type="submit" disabled={busy || !text.trim() || !offered}>
              Ask
            </Button>
          </div>
        )}
        <p className="text-[11px] text-muted">Answers can be wrong. Check the booking before you act on one.</p>
      </form>
    </aside>
  )
}

/** An answer as a line of conversation, for the follow-up after it. @param {Answer} a */
const asText = (a) => [a.text, ...a.lines, ...(a.table ? [a.table.columns.join(' | '), ...a.table.rows.map((r) => r.join(' | '))] : [])].filter(Boolean).join('\n')

/** @param {{ answer: Answer, references: Set<string>, onAsk: ((question: string) => void) | null }} props */
function AnswerBody({ answer: a, references, onAsk }) {
  return (
    <div className="grid min-w-0 gap-3 text-sm leading-relaxed">
      {a.text && (
        <p className="whitespace-pre-line">
          <Linked text={a.text} references={references} />
        </p>
      )}
      {a.lines.length > 0 && (
        <ul className="grid list-disc gap-1.5 pl-5">
          {a.lines.map((line, i) => (
            <li key={i}>
              <Linked text={line} references={references} />
            </li>
          ))}
        </ul>
      )}
      {a.table && (
        <div role="region" aria-label="Answer table" tabIndex={0} className="overflow-x-auto rounded-[14px] border border-line-soft bg-white/70">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr>
                {a.table.columns.map((c, i) => (
                  <th key={i} scope="col" className="border-b border-line-soft px-3 py-2 font-semibold whitespace-nowrap">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {a.table.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j} className="border-b border-line-soft/60 px-3 py-2 align-top">
                      <Linked text={cell} references={references} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {a.caveats.map((c, i) => (
        <p key={i} className="text-xs text-status-warning-fg">
          {c}
        </p>
      ))}
      {onAsk && a.followUp.length > 0 && (
        <ul className="grid justify-items-start gap-1" aria-label="Ask next">
          {a.followUp.map((q) => (
            <li key={q}>
              <button type="button" onClick={() => onAsk(q)} className="text-left text-[13px] font-medium text-accent hover:underline">
                {q}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Text with the bookings it names as links — only ones the console has. @param {{ text: string, references: Set<string> }} props */
function Linked({ text, references }) {
  return text.split(/\b([A-Z]{1,6}-[A-Z0-9]+)\b/).map((part, i) =>
    i % 2 && references.has(part) ? (
      <BookingLink key={i} bookingId={part} className="font-medium text-accent hover:underline">
        {part}
      </BookingLink>
    ) : (
      part
    ),
  )
}
