import { commit, clockNow, getState, newId } from './store'
import { CLOSED, isOpen, proposalProblem } from '../domain/sales'
import { lookup } from '../domain/bookings'
import { addMinutes } from '../domain/time'

/**
 * Sales on the sample workspace: the booking service's rules for enquiries
 * and proposals (`app/modules/sales`), worked in the store. Every call
 * answers like the HTTP client — `{ ok, data }` or `{ ok: false, error, code }`
 * — so `api/sales.js` and the client's page don't know the difference.
 *
 * @typedef {import('../domain/sales').Enquiry} Enquiry
 * @typedef {import('../domain/sales').Proposal} Proposal
 * @typedef {import('./http').HttpResult} HttpResult
 */

const FIRST_REPLY = 'Send the first reply'
const FOLLOW_UP = 'Follow up on the proposal'
const REPLIES = ['call', 'email', 'text', 'meeting']

const LABELS = /** @type {Record<string, string>} */ ({
  occasion: 'occasion', destination: 'where', date_from: 'from', date_to: 'to', dates_flexible: 'dates flexible', guests: 'guests', budget_cents: 'budget',
  interest: 'interested in', full_name: 'name', email: 'email', phone: 'phone', value_cents: 'deal value', owner_id: 'owner',
})

/** @param {any} data @returns {HttpResult} */
const done = (data) => ({ ok: true, data: structuredClone(data), status: 200 })
/** @param {string} error @param {string} [code] @param {number} [status] @returns {HttpResult} */
const refuse = (error, code = 'SALES_CONFLICT', status = 409) => ({ ok: false, error, code, status })
const missing = () => refuse('That enquiry isn’t here any more.', 'NOT_FOUND', 404)

const actor = () => getState().session.userId
const find = (/** @type {string} */ id) => getState().enquiries.find((e) => e.id === id)
const holding = (/** @type {string} */ proposalId) => getState().enquiries.find((e) => e.proposals?.some((p) => p.id === proposalId))

/** @param {string} kind @param {string | null} [body] @param {{ by?: string | null, proposalId?: string | null }} [o] */
const line = (kind, body = null, { by = actor(), proposalId = null } = {}) => ({ id: newId('act'), kind, body, proposal_id: proposalId, actor_id: by, created_at: clockNow() })

/** Change one enquiry and put lines on its timeline. @param {Enquiry} e @param {Partial<Enquiry>} changes @param {ReturnType<typeof line>[]} [lines] Newest first. */
function write(e, changes, lines = []) {
  const now = clockNow()
  const next = { ...e, ...changes, updated_at: now, activities: [...lines, ...(e.activities ?? [])], ...(lines.length ? { last_activity_at: now } : {}) }
  const p = next.proposals?.[0]
  next.latest_proposal = p ? { id: p.id, version: p.version, status: p.status, expired: p.expired, sent_at: p.sent_at, view_count: p.view_count, last_viewed_at: p.last_viewed_at } : null
  commit((s) => ({ ...s, enquiries: s.enquiries.some((x) => x.id === e.id) ? s.enquiries.map((x) => (x.id === e.id ? next : x)) : [next, ...s.enquiries] }))
  return next
}

/** @param {string} stage @param {Partial<Enquiry>} [extra] */
function stageChange(stage, extra = {}) {
  const closed = CLOSED.includes(stage)
  return { stage, stage_changed_at: clockNow(), closed_at: closed ? clockNow() : null, lost_reason: null, booking_id: null, ...(closed ? { next_step: null, next_step_at: null } : {}), ...extra }
}

/** The client has heard from us. @param {Enquiry} e */
const replied = (e) => ({
  ...(e.first_response_at ? {} : { first_response_at: clockNow() }),
  ...(e.next_step === FIRST_REPLY ? { next_step: null, next_step_at: null } : {}),
})

/** @param {Enquiry} e @param {string} id @param {Partial<Proposal>} changes */
const withProposal = (e, id, changes) => (e.proposals ?? []).map((p) => (p.id === id ? { ...p, ...changes } : p))

/** Fill an option from the catalog, as the service does. @param {any} o */
function resolveOption(o) {
  const offering = o.offering_id ? lookup(getState()).resolvedOfferings.get(o.offering_id) : null
  return {
    id: newId('opt'),
    offering_id: offering?.id ?? null,
    yacht_id: offering?.yachtId ?? null,
    yacht_name: offering?.yacht.name ?? o.yacht_name ?? '',
    trip_name: o.trip_name || offering?.experience.name || null,
    trip_date: o.trip_date ?? null,
    trip_time: o.trip_time ?? null,
    duration_minutes: o.duration_minutes ?? offering?.experience.durationMinutes ?? null,
    max_guests: o.max_guests ?? offering?.capacity.value ?? null,
    price_cents: o.price_cents,
    includes: o.includes ?? [],
    client_note: o.client_note ?? null,
    private_note: o.private_note ?? null,
  }
}

export const sampleSales = {
  /** @param {any} body */
  async create(body) {
    const s = getState()
    const now = clockNow()
    const number = Math.max(1000, ...s.enquiries.map((e) => Number(e.reference.slice(4)))) + 1
    const known = body.email ? s.customers.find((c) => c.email?.toLowerCase() === body.email.toLowerCase()) : null
    const blank = Object.fromEntries(
      ['widget_id', 'email', 'phone', 'occasion', 'destination', 'date_from', 'date_to', 'guests', 'budget_cents', 'interest', 'message', 'value_cents', 'owner_id', 'lost_reason', 'booking_id', 'first_response_at', 'closed_at', 'guest_booking', 'latest_proposal'].map((k) => [k, null]),
    )
    const e = /** @type {Enquiry} */ ({
      ...blank, currency: 'usd', dates_flexible: false, source: 'phone', ...body,
      id: newId('enq'), reference: `ENQ-${number}`, stage: 'new', customer_id: known?.id ?? null,
      next_step: FIRST_REPLY, next_step_at: addMinutes(now, 60), stage_changed_at: now, last_activity_at: now, created_at: now, updated_at: now, activities: [], proposals: [],
    })
    return done(write(e, {}, [line('created')]))
  },

  /** @param {string} id @param {Record<string, any>} body */
  async update(id, body) {
    const e = find(id)
    if (!e) return missing()
    const merged = { ...e, ...body }
    if (!merged.email && !merged.phone) return refuse('Keep an email address or a phone number.', 'VALIDATION_FAILED', 400)
    const named = Object.keys(LABELS).filter((k) => k in body && body[k] !== /** @type {any} */ (e)[k])
    return done(write(e, body, named.length ? [line('edited', `Changed: ${named.map((k) => LABELS[k]).join(', ')}`)] : []))
  },

  /** @param {string} id @param {{ stage: string, lost_reason?: string, booking_id?: string }} body */
  async stage(id, { stage, lost_reason, booking_id }) {
    const e = find(id)
    if (!e) return missing()
    if (stage === 'lost' && !lost_reason) return refuse('Say why the deal was lost.', 'VALIDATION_FAILED', 400)
    if (e.stage === stage) return refuse('The deal is already at this stage.')
    const booking = stage === 'booked' && booking_id ? getState().bookings.find((b) => b.id === booking_id) : null
    const extra = stage === 'lost' ? { lost_reason } : booking ? { booking_id: booking.id, guest_booking: { id: booking.id, reference: booking.id, status: booking.status } } : {}
    return done(write(e, stageChange(stage, extra), [line(`stage:${stage}`, booking ? `Booked as ${booking.id}` : (lost_reason ?? null))]))
  },

  /** @param {string} id @param {{ kind: string, body: string }} body */
  async log(id, { kind, body }) {
    const e = find(id)
    if (!e) return missing()
    return done(write(e, REPLIES.includes(kind) ? replied(e) : {}, [line(kind, body)]))
  },

  /** @param {string} enquiryId @param {any} body */
  async createProposal(enquiryId, body) {
    const e = find(enquiryId)
    if (!e) return missing()
    const now = clockNow()
    const p = /** @type {Proposal} */ ({
      intro: null, terms: null, valid_until: null, contact_name: null, contact_email: null, contact_phone: null, itinerary: [], currency: e.currency, ...body,
      id: newId('prop'), enquiry_id: e.id, version: Math.max(0, ...(e.proposals ?? []).map((x) => x.version)) + 1, status: 'draft', expired: false, sent_at: null, view_count: 0, first_viewed_at: null,
      last_viewed_at: null, decided_at: null, decided_by: null, approved_option_id: null, client_note: null, created_by: actor(), created_at: now, updated_at: now, options: (body.options ?? []).map(resolveOption),
    })
    write(e, { proposals: [p, ...(e.proposals ?? [])] })
    return done(p)
  },

  /** @param {string} id @param {any} body */
  async updateProposal(id, body) {
    const e = holding(id)
    const p = e?.proposals?.find((x) => x.id === id)
    if (!e || !p) return missing()
    if (p.status !== 'draft') return refuse('Only a draft can be changed. Make a new version instead.')
    const changes = { ...body, ...(body.options ? { options: body.options.map(resolveOption) } : {}), updated_at: clockNow() }
    write(e, { proposals: withProposal(e, id, changes) })
    return done({ ...p, ...changes })
  },

  /** @param {string} id */
  async deleteProposal(id) {
    const e = holding(id)
    if (!e) return missing()
    if (e.proposals?.find((x) => x.id === id)?.status !== 'draft') return refuse('Only a draft can be deleted. Make a new version instead.')
    write(e, { proposals: (e.proposals ?? []).filter((x) => x.id !== id) })
    return done({ id, deleted: true })
  },

  /** @param {string} id */
  async sendProposal(id) {
    const e = holding(id)
    const p = e?.proposals?.find((x) => x.id === id)
    if (!e || !p) return missing()
    if (p.status !== 'draft') return refuse('Only a draft can be sent. Make a new version instead.')
    if (!isOpen(e)) return refuse('This deal is closed. Move it back to an open stage first.')
    const problem = proposalProblem(p, getState().workspace.today)
    if (problem) return refuse(problem, 'VALIDATION_FAILED', 400)
    const now = clockNow()
    const early = ['new', 'qualified'].includes(e.stage)
    const proposals = (e.proposals ?? []).map((x) => (x.id === id ? { ...x, status: 'sent', sent_at: now } : x.status === 'sent' ? { ...x, status: 'replaced' } : x))
    write(
      e,
      { ...replied(e), ...(early ? stageChange('proposal') : {}), proposals, next_step: FOLLOW_UP, next_step_at: addMinutes(now, 60 * 48), ...(e.value_cents === null ? { value_cents: p.options[0].price_cents } : {}) },
      [line('proposal_sent', `Version ${p.version} · ${p.options.map((o) => o.yacht_name).join(', ')}`, { proposalId: id }), ...(early ? [line('stage:proposal')] : [])],
    )
    return done({ ...p, status: 'sent', sent_at: now, token: mint(id) })
  },

  /** @param {string} id */
  async linkProposal(id) {
    return holding(id) ? done({ id, token: mint(id) }) : missing()
  },

  /** @param {string} id */
  async revokeProposal(id) {
    const e = holding(id)
    const p = e?.proposals?.find((x) => x.id === id)
    if (!e || !p) return missing()
    if (p.status !== 'sent') return refuse('Only a proposal waiting for the client can be withdrawn.')
    write(e, { proposals: withProposal(e, id, { status: 'revoked' }), ...(e.next_step === FOLLOW_UP ? { next_step: null, next_step_at: null } : {}) }, [line('proposal_revoked', `Version ${p.version}`, { proposalId: id })])
    return done({ ...p, status: 'revoked' })
  },
}

/** @param {string} id */
function mint(id) {
  const token = `prp_sample_${Math.random().toString(36).slice(2, 12)}`
  commit((s) => ({ ...s, proposalTokens: { ...s.proposalTokens, [token]: id } }))
  return token
}

/* ---------------------------------------------------------------------------
   The client's page
--------------------------------------------------------------------------- */

/** @param {string} token */
function opened(token) {
  const id = getState().proposalTokens[token]
  const e = id ? holding(id) : null
  const p = e?.proposals?.find((x) => x.id === id)
  if (!e || !p) return { problem: refuse('This link doesn’t open a proposal.', 'NOT_FOUND', 404) }
  if (p.status === 'replaced') return { problem: refuse('There is a newer version of this proposal. Use the latest link we sent you.', 'PROPOSAL_REPLACED', 410) }
  if (p.status === 'revoked') return { problem: refuse('This proposal is no longer available.', 'PROPOSAL_WITHDRAWN', 410) }
  return { e, p }
}

/** What the client may read. Never a private note. @param {Enquiry} e @param {Proposal} p */
export function clientView(e, p) {
  return {
    title: p.title, intro: p.intro, terms: p.terms, status: p.status, expired: p.expired, currency: p.currency, valid_until: p.valid_until, itinerary: p.itinerary,
    client_name: e.full_name, guests: e.guests, contact: { name: p.contact_name, email: p.contact_email, phone: p.contact_phone }, approved_option_id: p.approved_option_id,
    options: p.options.map((o) => ({
      id: o.id, yacht_name: o.yacht_name, trip_name: o.trip_name, trip_date: o.trip_date, trip_time: o.trip_time, duration_minutes: o.duration_minutes, max_guests: o.max_guests,
      price_cents: o.price_cents, includes: o.includes, note: o.client_note, has_photo: Boolean(o.yacht_id),
    })),
  }
}

/** @param {string} token */
export function sampleProposalApi(token) {
  const view = () => {
    const now = opened(token)
    return now.problem ?? done(clientView(now.e, now.p))
  }
  return {
    async read() {
      const { problem, e, p } = opened(token)
      if (problem) return problem
      // One visit is one line on the timeline, however often the page reloads within half an hour.
      const quiet = p.last_viewed_at && new Date(clockNow()).getTime() - new Date(p.last_viewed_at).getTime() < 30 * 60000
      if (p.status === 'sent' && !quiet) {
        const now = clockNow()
        write(e, { proposals: withProposal(e, p.id, { view_count: p.view_count + 1, first_viewed_at: p.first_viewed_at ?? now, last_viewed_at: now }) }, [
          line('proposal_viewed', p.view_count ? 'Opened again' : 'Opened for the first time', { by: null, proposalId: p.id }),
        ])
      }
      return view()
    },
    /** @param {{ option_id: string, name: string, note: string | null }} body */
    async approve({ option_id, name, note }) {
      const { problem, e, p } = opened(token)
      if (problem) return problem
      if (p.status !== 'sent') return p.approved_option_id === option_id ? view() : refuse('This proposal has already been answered.', 'PROPOSAL_ANSWERED')
      const o = p.options.find((x) => x.id === option_id)
      if (!o) return refuse('Choose one of the yachts on this proposal.', 'VALIDATION_FAILED', 400)
      const early = !['contract', 'deposit'].includes(e.stage)
      write(
        e,
        {
          ...(early ? stageChange('contract') : {}),
          value_cents: o.price_cents, next_step: `Book ${o.yacht_name} and send the contract`, next_step_at: clockNow(),
          proposals: withProposal(e, p.id, { status: 'approved', decided_at: clockNow(), decided_by: name, approved_option_id: o.id, client_note: note }),
        },
        [line('proposal_approved', `${name} approved ${o.yacht_name}${note ? `: “${note}”` : ''}`, { by: null, proposalId: p.id }), ...(early ? [line('stage:contract', null, { by: null })] : [])],
      )
      return view()
    },
    /** @param {{ note: string | null }} body */
    async decline({ note }) {
      const { problem, e, p } = opened(token)
      if (problem) return problem
      if (p.status !== 'sent') return p.status === 'declined' ? view() : refuse('This proposal has already been answered.', 'PROPOSAL_ANSWERED')
      write(e, { next_step: 'Suggest other yachts', next_step_at: clockNow(), proposals: withProposal(e, p.id, { status: 'declined', decided_at: clockNow(), client_note: note }) }, [
        line('proposal_declined', `None of these suit${note ? `: “${note}”` : ''}`, { by: null, proposalId: p.id }),
      ])
      return view()
    },
    /** The sample yacht's own cover, for `YachtPhoto`. @param {string} optionId */
    photo(optionId) {
      const s = getState()
      const yachtId = opened(token).p?.options.find((o) => o.id === optionId)?.yacht_id
      return (yachtId && lookup(s).yachts.get(yachtId)?.hero) || null
    },
  }
}
