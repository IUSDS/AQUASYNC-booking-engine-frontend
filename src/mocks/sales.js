import { zonedInstant } from '../domain/time'

/**
 * Sample enquiries and proposals, in the booking service's own shape
 * (`GET /v2/admin/enquiries/{id}`). One deal at each stage, two of them late,
 * one proposal waiting on the client and one approved.
 */
const TZ = 'America/New_York'
const at = (/** @type {string} */ date, /** @type {string} */ time) => zonedInstant(date, time, TZ)

let line = 0
/**
 * @param {string} kind
 * @param {string} when
 * @param {string | null} [body]
 * @param {string | null} [actor] null: the client, or the system.
 * @param {string | null} [proposalId]
 */
const activity = (kind, when, body = null, actor = null, proposalId = null) => ({ id: `act-${++line}`, kind, body, proposal_id: proposalId, actor_id: actor, created_at: when })

/** @typedef {ReturnType<typeof activity>} Activity */

/** @param {{ id: string, yacht_name: string, price_cents: number } & Record<string, any>} fields */
const option = (fields) => ({
  offering_id: /** @type {string | null} */ (null),
  yacht_id: /** @type {string | null} */ (null),
  trip_name: /** @type {string | null} */ (null),
  trip_date: /** @type {string | null} */ (null),
  trip_time: /** @type {string | null} */ (null),
  duration_minutes: /** @type {number | null} */ (null),
  max_guests: /** @type {number | null} */ (null),
  includes: /** @type {string[]} */ ([]),
  client_note: /** @type {string | null} */ (null),
  private_note: /** @type {string | null} */ (null),
  ...fields,
})

/** @param {{ id: string, enquiry_id: string, title: string, options: ReturnType<typeof option>[], created_at: string } & Record<string, any>} fields */
const proposal = (fields) => ({
  version: 1,
  status: 'draft',
  expired: false,
  intro: /** @type {string | null} */ (null),
  terms: /** @type {string | null} */ (null),
  currency: 'usd',
  valid_until: /** @type {string | null} */ (null),
  itinerary: /** @type {{ time: string | null, title: string, detail: string | null }[]} */ ([]),
  contact_name: /** @type {string | null} */ ('Rachel Moore'),
  contact_email: /** @type {string | null} */ ('rachel@kokomoyachts.example'),
  contact_phone: /** @type {string | null} */ (null),
  sent_at: /** @type {string | null} */ (null),
  view_count: 0,
  first_viewed_at: /** @type {string | null} */ (null),
  last_viewed_at: /** @type {string | null} */ (null),
  decided_at: /** @type {string | null} */ (null),
  decided_by: /** @type {string | null} */ (null),
  approved_option_id: /** @type {string | null} */ (null),
  client_note: /** @type {string | null} */ (null),
  created_by: /** @type {string | null} */ ('u-rachel'),
  updated_at: fields.created_at,
  ...fields,
})

/** @typedef {ReturnType<typeof proposal>} Proposal */

/** @param {{ id: string, reference: string, full_name: string, created_at: string, activities: Activity[] } & Record<string, any>} fields */
const enquiry = (fields) => ({
  stage: 'new',
  source: 'website',
  widget_id: /** @type {string | null} */ (null),
  customer_id: /** @type {string | null} */ (null),
  email: /** @type {string | null} */ (null),
  phone: /** @type {string | null} */ (null),
  occasion: /** @type {string | null} */ (null),
  destination: /** @type {string | null} */ (null),
  date_from: /** @type {string | null} */ (null),
  date_to: /** @type {string | null} */ (null),
  dates_flexible: false,
  guests: /** @type {number | null} */ (null),
  budget_cents: /** @type {number | null} */ (null),
  currency: 'usd',
  interest: /** @type {string | null} */ (null),
  message: /** @type {string | null} */ (null),
  value_cents: /** @type {number | null} */ (null),
  owner_id: /** @type {string | null} */ (null),
  next_step: /** @type {string | null} */ (null),
  next_step_at: /** @type {string | null} */ (null),
  lost_reason: /** @type {string | null} */ (null),
  booking_id: /** @type {string | null} */ (null),
  first_response_at: /** @type {string | null} */ (null),
  closed_at: /** @type {string | null} */ (null),
  stage_changed_at: fields.created_at,
  updated_at: fields.created_at,
  last_activity_at: fields.activities[0]?.created_at ?? fields.created_at,
  guest_booking: /** @type {{ id: string, reference: string, status: string } | null} */ (null),
  latest_proposal: /** @type {{ id: string, version: number, status: string, expired: boolean, sent_at: string | null, view_count: number, last_viewed_at: string | null } | null} */ (null),
  proposals: /** @type {Proposal[] | undefined} */ ([]),
  ...fields,
  activities: /** @type {Activity[] | undefined} */ (fields.activities),
})

const received = (/** @type {string} */ when) => activity('created', when)

const avaOptions = [
  option({
    id: 'opt-ava-1', offering_id: 'serenity-celebration', yacht_id: 'serenity', yacht_name: 'Serenity', trip_name: 'Celebration charter',
    trip_date: '2026-10-03', trip_time: '15:00', duration_minutes: 240, max_guests: 22, price_cents: 260000,
    includes: ['Captain and mate', 'Fuel', 'Ice, water and coolers'], client_note: 'The most room on deck for dancing, and shade for the grandparents.',
    private_note: 'Can go to $2,450 if they hesitate.',
  }),
  option({
    id: 'opt-ava-2', offering_id: 'sea-breeze-celebration', yacht_id: 'sea-breeze', yacht_name: 'Sea Breeze', trip_name: 'Celebration charter',
    trip_date: '2026-10-03', trip_time: '15:00', duration_minutes: 240, max_guests: 18, price_cents: 210000,
    includes: ['Captain', 'Fuel', 'Ice, water and coolers'], client_note: 'A little smaller, and easy on the budget.',
  }),
]

export const enquiries = [
  enquiry({
    id: 'enq-1009', reference: 'ENQ-1009', full_name: 'Marcus Bell', email: 'marcus.bell@example.com', phone: '+1 941 555 0193', source: 'chat',
    created_at: at('2026-09-11', '07:52'), occasion: 'Birthday', destination: 'Sarasota', date_from: '2026-09-26', date_to: '2026-09-26', guests: 14, budget_cents: 250000,
    interest: 'Serenity', message: 'It’s my wife’s 40th. We’d love a sunset if we can get one, and we’ll bring our own food.',
    next_step: 'Send the first reply', next_step_at: at('2026-09-11', '08:52'),
    activities: [received(at('2026-09-11', '07:52'))],
  }),
  enquiry({
    id: 'enq-1008', reference: 'ENQ-1008', full_name: 'Priya Raman', email: 'priya.raman@example.com', source: 'website',
    created_at: at('2026-09-10', '19:20'), message: 'Do you do proposals at sunset? Just the two of us, some time in October.', occasion: 'Marriage proposal', guests: 2,
    date_from: '2026-10-10', date_to: '2026-10-24', dates_flexible: true,
    next_step: 'Send the first reply', next_step_at: at('2026-09-10', '20:20'),
    activities: [received(at('2026-09-10', '19:20'))],
  }),
  enquiry({
    id: 'enq-1007', reference: 'ENQ-1007', full_name: 'Tomás Herrera', email: 'tomas@herrera.example', phone: '+1 813 555 0171', source: 'phone', stage: 'qualified',
    created_at: at('2026-09-09', '11:05'), stage_changed_at: at('2026-09-09', '11:20'), occasion: 'Corporate event', destination: 'Tampa', date_from: '2026-10-15', guests: 20, budget_cents: 400000,
    owner_id: 'u-rachel', first_response_at: at('2026-09-09', '11:05'), next_step: 'Send yachts for October 15', next_step_at: at('2026-09-11', '16:00'),
    activities: [
      activity('stage:qualified', at('2026-09-09', '11:20'), null, 'u-rachel'),
      activity('call', at('2026-09-09', '11:18'), 'Team of 20, mostly from out of town. Wants lunch on board and a dock near the convention centre.', 'u-rachel'),
      activity('created', at('2026-09-09', '11:05'), null, 'u-rachel'),
    ],
  }),
  enquiry({
    id: 'enq-1006', reference: 'ENQ-1006', full_name: 'Ava Collins', email: 'ava.collins@example.com', phone: '+1 941 555 0126', source: 'website', stage: 'proposal',
    created_at: at('2026-09-07', '09:40'), stage_changed_at: at('2026-09-08', '14:10'), occasion: 'Birthday', destination: 'Sarasota', date_from: '2026-10-03', guests: 16, budget_cents: 280000, value_cents: 260000,
    owner_id: 'u-rachel', first_response_at: at('2026-09-07', '10:02'), next_step: 'Follow up on the proposal', next_step_at: at('2026-09-10', '14:10'),
    message: 'My son turns 21. Around 16 of us, the afternoon of October 3.',
    activities: [
      activity('proposal_viewed', at('2026-09-10', '21:14'), 'Opened again', null, 'prop-ava'),
      activity('proposal_viewed', at('2026-09-08', '17:31'), 'Opened for the first time', null, 'prop-ava'),
      activity('proposal_sent', at('2026-09-08', '14:10'), 'Version 1 · Serenity, Sea Breeze', 'u-rachel', 'prop-ava'),
      activity('stage:proposal', at('2026-09-08', '14:10'), null, 'u-rachel'),
      activity('email', at('2026-09-07', '10:02'), 'Thanked her and asked about food and music.', 'u-rachel'),
      received(at('2026-09-07', '09:40')),
    ],
    proposals: [
      proposal({
        id: 'prop-ava', enquiry_id: 'enq-1006', title: 'A 21st birthday on Sarasota Bay', status: 'sent', valid_until: '2026-09-19',
        intro: 'Hi Ava,\n\nHere are two yachts that fit 16 of you on the afternoon of October 3. Both leave from Sarasota and pass Lido Key at golden hour.',
        terms: 'A 30% deposit holds the date. The balance is due 14 days before you sail.',
        itinerary: [
          { time: '3:00 PM', title: 'Board at Marina Jack', detail: 'Bring the cake. There’s room in the galley fridge.' },
          { time: '4:00 PM', title: 'Swim stop at Lido Key', detail: null },
          { time: '6:30 PM', title: 'Back past the skyline', detail: null },
        ],
        options: avaOptions, created_at: at('2026-09-08', '13:45'), sent_at: at('2026-09-08', '14:10'), view_count: 2,
        first_viewed_at: at('2026-09-08', '17:31'), last_viewed_at: at('2026-09-10', '21:14'),
      }),
    ],
    latest_proposal: { id: 'prop-ava', version: 1, status: 'sent', expired: false, sent_at: at('2026-09-08', '14:10'), view_count: 2, last_viewed_at: at('2026-09-10', '21:14') },
  }),
  enquiry({
    id: 'enq-1005', reference: 'ENQ-1005', full_name: 'Charlotte Williams', email: 'charlotte.williams@example.com', phone: '+1 941 555 0148', source: 'referral', stage: 'contract', customer_id: 'c-charlotte',
    created_at: at('2026-09-03', '10:15'), stage_changed_at: at('2026-09-10', '18:22'), occasion: 'Family day', destination: 'Sarasota', date_from: '2026-11-07', guests: 10, value_cents: 205000,
    owner_id: 'u-hasnat', first_response_at: at('2026-09-03', '10:15'), next_step: 'Book Serenity and send the contract', next_step_at: at('2026-09-10', '18:22'),
    activities: [
      activity('proposal_approved', at('2026-09-10', '18:22'), 'Charlotte Williams approved Serenity: “Same crew as last year if you can!”', null, 'prop-charlotte'),
      activity('stage:contract', at('2026-09-10', '18:22')),
      activity('proposal_sent', at('2026-09-09', '12:00'), 'Version 1 · Serenity, Azure', 'u-hasnat', 'prop-charlotte'),
      activity('created', at('2026-09-03', '10:15'), null, 'u-hasnat'),
    ],
    proposals: [
      proposal({
        id: 'prop-charlotte', enquiry_id: 'enq-1005', title: 'Your family day in November', status: 'approved', created_by: 'u-hasnat', contact_name: 'Hasnat Siddiqui', contact_email: 'hasnat@kokomoyachts.example',
        options: [
          option({ id: 'opt-ch-1', offering_id: 'serenity-half-day', yacht_id: 'serenity', yacht_name: 'Serenity', trip_name: 'Private half-day charter', trip_date: '2026-11-07', trip_time: '10:00', duration_minutes: 240, max_guests: 22, price_cents: 205000, includes: ['Captain and mate', 'Fuel'] }),
          option({ id: 'opt-ch-2', offering_id: 'azure-half-day', yacht_id: 'azure', yacht_name: 'Azure', trip_name: 'Private half-day charter', trip_date: '2026-11-07', trip_time: '10:00', duration_minutes: 240, max_guests: 12, price_cents: 195000, includes: ['Captain', 'Fuel'] }),
        ],
        created_at: at('2026-09-09', '11:40'), sent_at: at('2026-09-09', '12:00'), view_count: 1, first_viewed_at: at('2026-09-10', '18:15'), last_viewed_at: at('2026-09-10', '18:15'),
        decided_at: at('2026-09-10', '18:22'), decided_by: 'Charlotte Williams', approved_option_id: 'opt-ch-1', client_note: 'Same crew as last year if you can!',
      }),
    ],
    latest_proposal: { id: 'prop-charlotte', version: 1, status: 'approved', expired: false, sent_at: at('2026-09-09', '12:00'), view_count: 1, last_viewed_at: at('2026-09-10', '18:15') },
  }),
  enquiry({
    id: 'enq-1004', reference: 'ENQ-1004', full_name: 'Jonah Pike', phone: '+1 727 555 0109', source: 'walk_in', stage: 'deposit',
    created_at: at('2026-09-01', '15:30'), stage_changed_at: at('2026-09-08', '09:00'), occasion: 'Fishing', destination: 'Sarasota', date_from: '2026-09-20', guests: 4, value_cents: 98000,
    owner_id: 'u-rachel', first_response_at: at('2026-09-01', '15:30'), next_step: 'Check the deposit has arrived', next_step_at: at('2026-09-12', '10:00'),
    activities: [activity('stage:deposit', at('2026-09-08', '09:00'), null, 'u-rachel'), activity('created', at('2026-09-01', '15:30'), null, 'u-rachel')],
  }),
  enquiry({
    id: 'enq-1003', reference: 'ENQ-1003', full_name: 'Michael Anderson', email: 'm.anderson@example.com', phone: '+1 727 555 0162', source: 'website', stage: 'booked', customer_id: 'c-michael',
    created_at: at('2026-08-30', '09:10'), stage_changed_at: at('2026-09-02', '12:00'), closed_at: at('2026-09-02', '12:00'), occasion: 'Just for fun', guests: 6, value_cents: 145000, owner_id: 'u-rachel', booking_id: 'AQ-1049',
    first_response_at: at('2026-08-30', '09:31'), guest_booking: { id: 'AQ-1049', reference: 'AQ-1049', status: 'confirmed' },
    activities: [activity('stage:booked', at('2026-09-02', '12:00'), 'Booked as AQ-1049', 'u-rachel'), activity('call', at('2026-08-30', '09:31'), 'Wants a relaxed coastal trip.', 'u-rachel'), received(at('2026-08-30', '09:10'))],
  }),
  enquiry({
    id: 'enq-1002', reference: 'ENQ-1002', full_name: 'Renata Silva', email: 'renata.silva@example.com', source: 'social', stage: 'lost',
    created_at: at('2026-08-24', '13:00'), stage_changed_at: at('2026-09-04', '10:00'), closed_at: at('2026-09-04', '10:00'), occasion: 'Wedding', guests: 40, budget_cents: 900000, owner_id: 'u-hasnat', lost_reason: 'Yacht not available',
    first_response_at: at('2026-08-24', '13:40'),
    activities: [activity('stage:lost', at('2026-09-04', '10:00'), 'Yacht not available', 'u-hasnat'), activity('email', at('2026-08-24', '13:40'), 'Told her our largest yacht takes 22.', 'u-hasnat'), activity('created', at('2026-08-24', '13:00'), null, 'u-hasnat')],
  }),
]

/** The sample proposals' client links, by token. The booking service keeps only a hash of each. */
export const proposalTokens = /** @type {Record<string, string>} */ ({ prp_sample_ava: 'prop-ava', prp_sample_charlotte: 'prop-charlotte' })
