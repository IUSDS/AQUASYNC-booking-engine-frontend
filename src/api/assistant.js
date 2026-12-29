import { get, post } from './http'

/**
 * The office assistant in the Booking Engine API: a few ready-made questions
 * about the day, and any other asked in words. It reads this company's
 * records and changes nothing.
 *
 * A ready-made question is answered from the records even when no AI is set
 * up (`summary_source: 'rules'`). One asked in words needs the AI, and says so
 * when it can't answer.
 */

const ASSISTANT = '/v2/admin/assistant'

/** An answer in words takes the AI a while; the API gives up inside a minute. */
const ASK_TIMEOUT_MS = 60000

/** The most the API takes: earlier turns sent back with a follow-up, and the length of each. */
const MAX_TURNS = 20
const MAX_TURN = 4000
export const MAX_QUESTION = 1000

/**
 * @typedef {{
 *   text: string,
 *   lines: string[],
 *   table: { columns: string[], rows: string[][] } | null,
 *   followUp: string[],
 *   caveats: string[],
 *   byAi: boolean,
 * }} Answer
 * @typedef {{ ok: true, answer: Answer } | { ok: false, error: string }} AnswerResult
 */

/** @param {unknown} x */
const texts = (x) => (Array.isArray(x) ? x.map(String).filter((t) => t.trim()) : [])

/**
 * The ready-made questions the API offers.
 *
 * @param {unknown} _query
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function readQuestions(_query, { signal } = {}) {
  const r = await get(`${ASSISTANT}/queries`, { signal })
  if (!r.ok) return r
  return {
    ...r,
    data: {
      questions: /** @type {{ key: string, title: string, question: string }[]} */ (
        (r.data?.queries ?? []).filter((/** @type {any} */ q) => /^[a-z-]+$/.test(q.query)).map((/** @type {any} */ q) => ({ key: q.query, title: q.title, question: q.question }))
      ),
      canAsk: r.data?.ai?.configured !== false,
    },
  }
}

/** @param {import('./http').HttpFailure} r */
function problemOf(r) {
  if (r.code === 'AI_NOT_CONFIGURED') return 'Questions in your own words aren’t set up in the booking service yet. The ready-made ones work.'
  // The HTTP client names every 429 RATE_LIMITED, whatever code came with it.
  if (r.code === 'AI_RATE_LIMITED' || r.code === 'RATE_LIMITED') {
    const wait = Number(r.problem?.ai?.retry_after_seconds ?? r.retryAfter)
    return `The assistant is busy. Try again ${wait > 0 ? `in ${wait < 90 ? `${Math.ceil(wait)} seconds` : `${Math.ceil(wait / 60)} minutes`}` : 'shortly'}.`
  }
  if (r.code === 'AI_TIMED_OUT' || r.code === 'TIMEOUT') return 'That took too long. Try again, or ask about fewer records.'
  if (r.code === 'AI_ANSWER_REJECTED') return 'The answer didn’t match your records, so it isn’t shown. Try asking another way.'
  if (r.code === 'AI_UNAVAILABLE') return 'The assistant can’t answer just now. Try again in a few minutes.'
  return r.error
}

/**
 * Answer a ready-made question.
 *
 * @param {string} key
 * @returns {Promise<AnswerResult>}
 */
export async function runQuestion(key) {
  const r = await get(`${ASSISTANT}/${key}`, { timeout: ASK_TIMEOUT_MS })
  if (!r.ok) return { ok: false, error: problemOf(r) }
  const d = r.data ?? {}
  const actions = (d.actions ?? []).map((/** @type {any} */ a) => [a.reference, a.action].filter(Boolean).join(': '))
  return { ok: true, answer: { text: d.summary ?? '', lines: [...texts(d.highlights), ...texts(actions)], table: null, followUp: [], caveats: [], byAi: d.summary_source === 'ai' } }
}

/**
 * Ask in words. The API keeps no conversation, so the turns before go with it.
 *
 * @param {string} question
 * @param {{ role: 'user' | 'assistant', content: string }[]} history
 * @returns {Promise<AnswerResult>}
 */
export async function ask(question, history) {
  const turns = history
    .map((t) => ({ role: t.role, content: t.content.trim().slice(0, MAX_TURN) }))
    .filter((t) => t.content)
    .slice(-MAX_TURNS)
  const r = await post(`${ASSISTANT}/ask`, { question: question.trim().slice(0, MAX_QUESTION), history: turns }, { timeout: ASK_TIMEOUT_MS })
  if (!r.ok) return { ok: false, error: problemOf(r) }
  const d = r.data ?? {}
  const rows = Array.isArray(d.rows) ? d.rows : []
  return {
    ok: true,
    answer: {
      text: d.answer ?? '',
      lines: d.format === 'list' ? texts(d.items) : [],
      table: d.format === 'table' && rows.length ? { columns: texts(d.columns), rows: rows.map((/** @type {unknown[]} */ row) => row.map((c) => (c === null || c === undefined ? '' : String(c)))) } : null,
      followUp: texts(d.follow_up),
      caveats: texts(d.caveats),
      byAi: true,
    },
  }
}
