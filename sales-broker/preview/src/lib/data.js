import { $ } from './money'

/** The sample brokerage. Every person, firm, yacht and builder here is made up. */
export const FIRM = { name: 'Marlowe Reef', legal: 'Marlowe Reef Yacht Sales', place: 'Miami, Florida', phone: '(305) 555-0142', email: 'hello@marlowereef.example' }

export const STAFF = [
  { id: 'dana', name: 'Dana Whitlock', role: 'Senior broker', admin: false, licensed: true },
  { id: 'theo', name: 'Theo Marchetti', role: 'Broker', admin: false, licensed: false },
  { id: 'priya', name: 'Priya Raman', role: 'Broker', admin: false, licensed: false },
  { id: 'owen', name: 'Owen Castellanos', role: 'Managing broker', admin: true, licensed: true },
]

export const FORMS = {
  silenceRejects: { name: 'US-style purchase form', silence: 'rejected', decisionDays: 15, depositDays: 3, closingDays: 30, text: 'no written answer means the buyer has rejected the yacht' },
  silenceAccepts: { name: 'Mediterranean-style purchase form', silence: 'accepted', decisionDays: 14, depositDays: 4, closingDays: 30, text: 'no written answer means the buyer has accepted the yacht' },
}

const yacht = (/** @type {any} */ y) => ({ visibility: 'public', charters: false, agreement: null, prices: [], publications: [], draft: {}, ...y })
const central = (/** @type {string} */ from, /** @type {string} */ to, /** @type {any} */ more = {}) => ({ type: 'Central listing', from, to, noticeBy: '', renews: true, noticeDays: 30, protectionMonths: 6, rate: 10, minimum: $(20000), signed: true, ...more })
const sites = (/** @type {string} */ when, /** @type {number} */ n = 3) =>
  [
    { site: 'Our website', on: true, updated: when, views: 1840 },
    { site: 'Listing network A', on: n > 1, updated: n > 1 ? when : '', views: 960 },
    { site: 'Listing network B', on: n > 2, updated: n > 2 ? when : '', views: 412 },
  ]

/** @returns {any} */
export const seed = () => ({
  now: '2027-01-12T09:40',
  me: 'dana',
  staff: STAFF.map((s) => ({ ...s, active: true, email: `${s.id}@marlowereef.example` })),
  duty: 'priya',
  settings: { accent: '#346bea', ack: true, remind: [7, 3, 1], form: 'silenceRejects', house: 40, checklist: ['Closing statement signed by a licensed broker', 'Bill of sale', 'Lien search is clear', 'Registration or documentation papers', 'Loan payoff letter, if there is a loan', 'Insurance starts on the closing date', 'Keys, manuals and tender papers handed over'], lost: ['Bought elsewhere', 'Price', 'Financing refused', 'Timing', 'Stopped replying'] },

  listings: [
    yacht({ id: 'solenne', ref: 'MR-1042', name: 'Solenne', builder: 'Corrente', model: '118 Tri-deck', year: 2014, length: 118, beam: "24' 7\"", draft_ft: "6' 11\"", type: 'Motor yacht', cabins: 5, sleeps: 10, engines: '2 × 1,825 hp diesel', hours: 2140, hull: 'Fiberglass', cruise: 13, place: 'Fort Lauderdale, Florida', price: $(7950000), status: 'live', broker: 'dana', seller: 'harcourt', listed: '2026-09-21', photos: ['motor', 'interior', 'dining', 'hero'], charters: true, words: 'A three-deck motor yacht kept by one owner since new. The main saloon opens straight onto a shaded aft deck, and the full-beam owner’s cabin sits forward on the main deck. Both engines had their major service in June 2026.',
      agreement: central('2026-09-21', '2027-09-20'), prices: [{ at: '2026-09-21', from: null, to: $(8450000), why: 'Agreed at listing' }, { at: '2026-11-16', from: $(8450000), to: $(7950000), why: 'Eight weeks live, two showings, no offers. Owner agreed on the phone.' }], publications: sites('2026-11-16') }),
    yacht({ id: 'meridian', ref: 'MR-1037', name: 'Blue Meridian', builder: 'Halden', model: '62 Express', year: 2017, length: 62, beam: "16' 5\"", draft_ft: "4' 9\"", type: 'Motor yacht', cabins: 3, sleeps: 6, engines: '2 × 1,200 hp diesel', hours: 980, hull: 'Fiberglass', cruise: 26, place: 'Miami Beach, Florida', price: $(1295000), status: 'contract', broker: 'dana', seller: 'lindqvist', listed: '2026-08-10', photos: ['express', 'saloon', 'marina'], charters: true, words: 'A fast open-plan express yacht with a hardtop that slides away. Three cabins, a proper galley and a garage for the tender.',
      agreement: central('2026-08-10', '2027-08-09'), prices: [{ at: '2026-08-10', from: null, to: $(1350000), why: 'Agreed at listing' }, { at: '2026-10-19', from: $(1350000), to: $(1295000), why: 'Matched two similar boats that sold in September' }], publications: sites('2026-12-18') }),
    yacht({ id: 'paloma', ref: 'MR-1029', name: 'Paloma', builder: 'Corrente', model: '88 Raised Pilothouse', year: 2016, length: 88, beam: "20' 8\"", draft_ft: "5' 10\"", type: 'Motor yacht', cabins: 4, sleeps: 8, engines: '2 × 1,600 hp diesel', hours: 1720, hull: 'Fiberglass', cruise: 18, place: 'Key Biscayne, Florida', price: $(2450000), status: 'contract', broker: 'theo', seller: 'castell', listed: '2026-05-04', photos: ['turquoise', 'interior', 'dining'], words: 'A raised-pilothouse cruiser set up for long stays aboard, with a country galley and shaded flybridge.',
      agreement: central('2026-05-04', '2027-05-03'), prices: [{ at: '2026-05-04', from: null, to: $(2450000), why: 'Agreed at listing' }], publications: sites('2026-12-10') }),
    yacht({ id: 'windrose', ref: 'MR-1044', name: 'Windrose', builder: 'Marisol', model: '52 Catamaran', year: 2020, length: 52, beam: "28' 3\"", draft_ft: "4' 11\"", type: 'Catamaran', cabins: 4, sleeps: 8, engines: '2 × 80 hp diesel', hours: 1310, hull: 'Fiberglass', cruise: 8, place: 'St. Petersburg, Florida', price: $(1185000), status: 'live', broker: 'theo', seller: 'okonkwo', listed: '2026-08-31', photos: ['catamaran', 'saloon', 'sunset'], words: 'An owner’s-version catamaran with solar, a watermaker and new sails in 2025. Ready to cross the Gulf Stream tomorrow.',
      agreement: central('2026-08-31', '2027-08-30'), prices: [{ at: '2026-08-31', from: null, to: $(1185000), why: 'Agreed at listing' }], publications: sites('2026-11-04') }),
    yacht({ id: 'tamarind', ref: 'MR-1021', name: 'Tamarind', builder: 'Marisol', model: '45 Catamaran', year: 2018, length: 45, beam: "25' 0\"", draft_ft: "4' 3\"", type: 'Catamaran', cabins: 3, sleeps: 6, engines: '2 × 57 hp diesel', hours: 2260, hull: 'Fiberglass', cruise: 7, place: 'Key West, Florida', price: $(729000), status: 'live', broker: 'dana', seller: 'novak', listed: '2026-02-16', photos: ['calm', 'interior', 'sunset'], words: 'A well-travelled catamaran with a tidy service book, new standing rigging in 2024 and lithium batteries.',
      agreement: central('2026-02-16', '2027-02-15'), prices: [{ at: '2026-02-16', from: null, to: $(795000), why: 'Agreed at listing' }, { at: '2026-07-06', from: $(795000), to: $(729000), why: 'Owner wants to sell before hurricane insurance renews' }], publications: sites('2026-07-06') }),
    yacht({ id: 'wing', ref: 'MR-1046', name: 'Little Wing', builder: 'Halden', model: '48 Flybridge', year: 2020, length: 48, beam: "14' 9\"", draft_ft: "3' 11\"", type: 'Motor yacht', cabins: 2, sleeps: 4, engines: '2 × 670 hp diesel', hours: 415, hull: 'Fiberglass', cruise: 24, place: 'Naples, Florida', price: $(945000), status: 'live', broker: 'priya', seller: 'ferraro', listed: '2026-11-23', photos: ['aerial', 'saloon'], words: 'Low hours, one careful owner, and a joystick that makes docking for two easy.',
      agreement: central('2026-11-23', '2027-11-22'), prices: [{ at: '2026-11-23', from: null, to: $(945000), why: 'Agreed at listing' }], publications: sites('2026-11-23') }),
    yacht({ id: 'kestrel', ref: 'MR-1039', name: 'Kestrel', builder: 'Thorne', model: '45 Cruiser', year: 2012, length: 45, beam: "14' 1\"", draft_ft: "6' 7\"", type: 'Sailing yacht', cabins: 3, sleeps: 6, engines: '75 hp diesel', hours: 2890, hull: 'Fiberglass', cruise: 7, place: 'Sarasota, Florida', price: $(289000), status: 'live', broker: 'priya', seller: 'bright', listed: '2026-07-13', photos: ['sloop', 'sunset'], words: 'An easy two-handed cruiser with in-mast furling, a new autopilot and a full set of canvas.',
      agreement: central('2026-07-13', '2027-07-12'), prices: [{ at: '2026-07-13', from: null, to: $(315000), why: 'Agreed at listing' }, { at: '2026-10-05', from: $(315000), to: $(289000), why: 'Survey found osmosis repairs due. Priced in.' }], publications: sites('2026-10-05', 2) }),
    yacht({ id: 'altamar', ref: 'MR-1045', name: 'Alta Mar', builder: 'Corrente', model: '124 Tri-deck', year: 2018, length: 124, beam: "25' 9\"", draft_ft: "7' 3\"", type: 'Motor yacht', cabins: 6, sleeps: 12, engines: '2 × 2,000 hp diesel', hours: 1290, hull: 'Aluminum', cruise: 14, place: 'Palm Beach, Florida', price: $(12400000), status: 'live', visibility: 'firm', broker: 'owen', seller: 'castell', listed: '2026-10-26', photos: ['superyacht', 'interior', 'dining'], words: 'Offered quietly at the owner’s request. Details only to buyers we have qualified.',
      agreement: central('2026-10-26', '2027-04-25', { renews: false, rate: 8 }), prices: [{ at: '2026-10-26', from: null, to: $(12400000), why: 'Agreed at listing' }], publications: [] }),
    yacht({ id: 'heron', ref: 'MR-1048', name: 'Night Heron', builder: 'Halden', model: '42 Sports Cruiser', year: 2023, length: 42, beam: "13' 2\"", draft_ft: "3' 5\"", type: 'Motor yacht', cabins: 2, sleeps: 4, engines: '2 × 480 hp diesel', hours: 160, hull: 'Fiberglass', cruise: 30, place: 'Coconut Grove, Florida', price: $(685000), status: 'preparing', broker: 'dana', seller: 'reyes', listed: '', photos: ['cruiser'], words: '',
      agreement: central('2027-01-11', '2028-01-10', { signed: false }), prices: [{ at: '2027-01-11', from: null, to: $(685000), why: 'Broker’s valuation, agreed with the owner' }], publications: [] }),
    yacht({ id: 'juniper', ref: 'MR-1018', name: 'Juniper', builder: 'Thorne', model: '50 Classic', year: 2011, length: 50, beam: "15' 0\"", draft_ft: "7' 2\"", type: 'Sailing yacht', cabins: 3, sleeps: 6, engines: '100 hp diesel', hours: 3120, hull: 'Fiberglass', cruise: 8, place: 'Miami, Florida', price: $(389000), status: 'sold', broker: 'dana', seller: 'bright', listed: '2026-06-08', photos: ['reef', 'sunset'], words: 'Sold in December 2026.',
      agreement: central('2026-06-08', '2027-06-07'), prices: [{ at: '2026-06-08', from: null, to: $(389000), why: 'Agreed at listing' }], publications: [] }),
  ],

  /** Yachts other firms are selling that our buyers are after. */
  outsideYachts: [{ id: 'oriole', name: 'Oriole', builder: 'Thorne', model: '54 Offshore', year: 2016, length: 54, type: 'Sailing yacht', place: 'Annapolis, Maryland', price: $(615000), photos: ['sunset'], firm: 'Chesapeake Lantern Yachts', broker: 'Marguerite Oyelaran' }],

  contacts: [
    { id: 'harcourt', name: 'Beatrix Harcourt', roles: ['Seller'], phone: '(954) 555-0117', email: 'b.harcourt@mail.example', city: 'Fort Lauderdale, Florida', broker: 'dana', since: '2026-08-28', related: [{ name: 'Captain Lionel Sayers', as: 'Captain' }], prefers: 'Phone, mornings' },
    { id: 'lindqvist', name: 'Anders Lindqvist', roles: ['Seller'], phone: '(305) 555-0163', email: 'anders@lindqvist.example', city: 'Miami Beach, Florida', broker: 'dana', since: '2026-07-20', related: [], prefers: 'Email' },
    { id: 'castell', name: 'Castell Marine Holdings', company: true, roles: ['Seller'], phone: '(561) 555-0129', email: 'office@castellmarine.example', city: 'Palm Beach, Florida', broker: 'owen', since: '2025-11-03', related: [{ name: 'Simone Castell', as: 'Owner' }, { name: 'Grant Pell', as: 'Lawyer' }], prefers: 'Email, copy the lawyer' },
    { id: 'okonkwo', name: 'Chidi Okonkwo', roles: ['Seller'], phone: '(727) 555-0184', email: 'chidi.o@mail.example', city: 'St. Petersburg, Florida', broker: 'theo', since: '2026-08-12', related: [], prefers: 'Text' },
    { id: 'novak', name: 'Milena Novak', roles: ['Seller'], phone: '(305) 555-0191', email: 'milena.novak@mail.example', city: 'Key West, Florida', broker: 'dana', since: '2026-01-30', related: [], prefers: 'Phone' },
    { id: 'ferraro', name: 'Lucia Ferraro', roles: ['Seller', 'Buyer'], phone: '(239) 555-0135', email: 'lucia@ferraro.example', city: 'Naples, Florida', broker: 'priya', since: '2026-10-29', related: [{ name: 'Paul Ferraro', as: 'Spouse' }], prefers: 'Email' },
    { id: 'bright', name: 'Tobias Bright', roles: ['Seller'], phone: '(941) 555-0172', email: 'tobias.bright@mail.example', city: 'Sarasota, Florida', broker: 'priya', since: '2026-05-19', related: [], prefers: 'Phone' },
    { id: 'reyes', name: 'Camila Reyes', roles: ['Seller'], phone: '(786) 555-0108', email: 'camila.reyes@mail.example', city: 'Coconut Grove, Florida', broker: 'dana', since: '2026-12-15', related: [], prefers: 'Text' },
    { id: 'whitcombe', name: 'Rosalind Whitcombe', roles: ['Buyer'], phone: '(212) 555-0150', email: 'r.whitcombe@mail.example', city: 'New York, New York', broker: 'dana', since: '2026-10-08', related: [{ name: 'Hugo Whitcombe', as: 'Spouse' }], prefers: 'Email' },
    { id: 'halvorsen', name: 'Ingrid Halvorsen', roles: ['Buyer'], phone: '(713) 555-0126', email: 'ingrid@halvorsen.example', city: 'Houston, Texas', broker: 'theo', since: '2026-11-30', related: [{ name: 'Marcus Tran', as: 'Lawyer' }], prefers: 'Phone, evenings' },
    { id: 'delacroix', name: 'Julien Delacroix', roles: ['Buyer'], phone: '(404) 555-0139', email: 'jdelacroix@mail.example', city: 'Atlanta, Georgia', broker: 'priya', since: '2026-09-14', related: [], prefers: 'Email' },
    { id: 'sterling', name: 'Sterling Family Office', company: true, roles: ['Buyer'], phone: '(312) 555-0177', email: 'marine@sterlingfo.example', city: 'Chicago, Illinois', broker: 'priya', since: '2026-10-21', related: [{ name: 'Adaeze Sterling', as: 'Principal' }], prefers: 'Email' },
    { id: 'ferreira', name: 'Naomi Ferreira', roles: ['Buyer', 'Charter guest'], phone: '(813) 555-0166', email: 'naomi.f@mail.example', city: 'Tampa, Florida', broker: 'theo', since: '2026-03-22', related: [], prefers: 'Text' },
    { id: 'kapoor', name: 'Arjun Kapoor', roles: ['Buyer', 'Charter guest'], phone: '(650) 555-0143', email: 'arjun.k@mail.example', city: 'San Jose, California', broker: 'dana', since: '2025-12-27', related: [], prefers: 'Email' },
    { id: 'mbeki', name: 'Thandi Mbeki', roles: ['Buyer'], phone: '(202) 555-0119', email: 'thandi.mbeki@mail.example', city: 'Washington, D.C.', broker: 'priya', since: '2026-12-02', related: [], prefers: 'Phone' },
    { id: 'garrison', name: 'Wade Garrison', roles: ['Buyer'], phone: '(843) 555-0188', email: 'wade.g@mail.example', city: 'Charleston, South Carolina', broker: 'dana', since: '2026-12-19', related: [], prefers: 'Phone' },
    { id: 'yoon', name: 'Eliza Yoon', roles: ['Buyer'], phone: '(206) 555-0101', email: 'eliza.yoon@mail.example', city: 'Seattle, Washington', broker: 'theo', since: '2027-01-05', related: [], prefers: 'Email' },
    { id: 'pruitt', name: 'Desmond Pruitt', roles: ['Seller'], phone: '(772) 555-0155', email: 'd.pruitt@mail.example', city: 'Stuart, Florida', broker: 'theo', since: '2026-12-08', related: [], prefers: 'Phone' },
    { id: 'vance', name: 'Harriet Vance', roles: ['Seller'], phone: '(954) 555-0148', email: 'harriet.vance@mail.example', city: 'Hollywood, Florida', broker: 'dana', since: '2026-12-21', related: [], prefers: 'Email' },
    { id: 'abara', name: 'Femi Abara', roles: ['Seller'], phone: '(904) 555-0122', email: 'femi.abara@mail.example', city: 'Jacksonville, Florida', broker: 'priya', since: '2027-01-08', related: [], prefers: 'Phone' },
  ],

  enquiries: [
    { id: 'e1', kind: 'buy', name: 'Arjun Kapoor', email: 'arjun.k@mail.example', phone: '(650) 555-0143', contact: 'kapoor', listing: 'solenne', source: 'Our website', at: '2027-01-12T09:34', owner: 'dana', why: 'Solenne’s broker', message: 'We chartered Solenne last Christmas and never stopped talking about it. Is it true it’s for sale? We’d like to come and look at it properly, ideally this Thursday.', replied: '' },
    { id: 'e2', kind: 'sell', name: 'Leonie Strand', email: 'leonie.strand@mail.example', phone: '(305) 555-0194', contact: null, listing: null, source: 'Valuation form', at: '2027-01-12T08:05', owner: 'priya', why: 'Duty broker', message: 'Halden 55 Flybridge, 2019, about 600 hours, kept in Coral Gables. Thinking of selling this spring. What might it be worth?', replied: '' },
    { id: 'e3', kind: 'buy', name: 'Caleb Montrose', email: 'caleb.montrose@mail.example', phone: '(615) 555-0131', contact: null, listing: 'wing', source: 'Listing network A', at: '2027-01-11T16:20', owner: 'priya', why: 'Little Wing’s broker', message: 'Is Little Wing still available? Can you send the service history?', replied: '' },
    { id: 'e4', kind: 'buy', name: 'Eliza Yoon', email: 'eliza.yoon@mail.example', phone: '(206) 555-0101', contact: 'yoon', listing: 'windrose', source: 'Listing network B', at: '2027-01-11T11:02', owner: 'theo', why: 'Already Eliza’s broker', message: 'Following up on Windrose. Does the watermaker stay with the boat?', replied: '2027-01-11T11:20' },
    { id: 'e5', kind: 'buy', name: 'Gareth Lomax', email: 'g.lomax@mail.example', phone: '', contact: null, listing: 'tamarind', source: 'Our website', at: '2027-01-10T14:12', owner: 'dana', why: 'Tamarind’s broker', message: 'What is the lowest the owner would take for Tamarind?', replied: '2027-01-10T15:05' },
    { id: 'e6', kind: 'sell', name: 'Femi Abara', email: 'femi.abara@mail.example', phone: '(904) 555-0122', contact: 'abara', listing: null, source: 'Phone call', at: '2027-01-08T10:30', owner: 'priya', why: 'Duty broker', message: 'Owns a Thorne 48 in Jacksonville. Moving abroad and wants it sold by summer.', replied: '2027-01-08T10:30', converted: 'seller' },
  ],

  buyers: [
    { id: 'whitcombe', contact: 'whitcombe', broker: 'dana', stage: 'offer', sale: 's1', brief: { budget: $(1300000), min: 55, max: 68, type: 'Motor yacht', from: 2015, cabins: 3, place: 'Florida', use: 'Weekends and the Bahamas', money: 'Cash', when: 'Before Easter', trade: '' }, next: { what: 'Ask Rosalind for a written decision', due: '2027-01-13' }, shortlist: ['meridian', 'wing'], opened: '2026-11-19T20:14', likes: ['meridian'] },
    { id: 'halvorsen', contact: 'halvorsen', broker: 'theo', stage: 'offer', brief: { budget: $(8000000), min: 100, max: 130, type: 'Motor yacht', from: 2012, cabins: 5, place: 'Florida or the Bahamas', use: 'Family, some charter', money: 'Loan, approved', when: 'By March', trade: 'Corrente 82, 2011' }, next: { what: 'Answer the third offer on Solenne', due: '2027-01-12' }, shortlist: ['solenne'], opened: '2026-12-14T19:40', likes: ['solenne'] },
    { id: 'ferreira', contact: 'ferreira', broker: 'theo', stage: 'offer', brief: { budget: $(1150000), min: 45, max: 55, type: 'Catamaran', from: 2017, cabins: 4, place: 'Gulf Coast', use: 'Living aboard', money: 'Cash', when: 'This spring', trade: '' }, next: { what: 'Take the offer to Chidi', due: '2027-01-12' }, shortlist: ['windrose', 'tamarind'], opened: '2027-01-03T08:52', likes: ['windrose'] },
    { id: 'kapoor', contact: 'kapoor', broker: 'dana', stage: 'viewing', brief: { budget: $(8500000), min: 105, max: 125, type: 'Motor yacht', from: 2013, cabins: 5, place: 'Florida', use: 'Family holidays', money: 'Cash', when: 'No rush', trade: '' }, next: { what: 'Reply and offer Thursday after the charter', due: '2027-01-12' }, shortlist: ['solenne'], opened: '', likes: [] },
    { id: 'mbeki', contact: 'mbeki', broker: 'priya', stage: 'viewing', brief: { budget: $(1000000), min: 42, max: 52, type: 'Motor yacht', from: 2018, cabins: 2, place: 'Florida, west coast', use: 'Day trips', money: 'Loan, not applied yet', when: 'By June', trade: '' }, next: { what: 'Show Little Wing', due: '2027-01-13' }, shortlist: ['wing', 'heron'], opened: '2027-01-09T21:05', likes: ['wing'] },
    { id: 'garrison', contact: 'garrison', broker: 'dana', stage: 'shortlist', brief: { budget: $(750000), min: 40, max: 48, type: 'Catamaran', from: 2016, cabins: 3, place: 'Anywhere on the East Coast', use: 'A year of cruising', money: 'Cash', when: 'By April', trade: '' }, next: null, shortlist: ['tamarind'], opened: '2027-01-02T13:31', likes: [] },
    { id: 'yoon', contact: 'yoon', broker: 'theo', stage: 'qualified', brief: { budget: $(1250000), min: 48, max: 56, type: 'Catamaran', from: 2019, cabins: 4, place: 'Florida', use: 'Pacific crossing', money: 'Loan, approved', when: 'By May', trade: 'Thorne 40, 2009' }, next: { what: 'Send Windrose’s equipment list', due: '2027-01-14' }, shortlist: [], opened: '', likes: [] },
    { id: 'ferraro', contact: 'ferraro', broker: 'priya', stage: 'new', brief: { budget: $(1500000), min: 55, max: 65, type: 'Motor yacht', from: 2018, cabins: 3, place: 'Naples, Florida', use: 'Moving up from Little Wing', money: 'Sale of Little Wing', when: 'After the sale', trade: 'Little Wing' }, next: { what: 'Call to fill in the brief', due: '2027-01-15' }, shortlist: [], opened: '', likes: [] },
    { id: 'delacroix', contact: 'delacroix', broker: 'priya', stage: 'offer', sale: 's3', brief: { budget: $(650000), min: 48, max: 56, type: 'Sailing yacht', from: 2014, cabins: 3, place: 'Chesapeake', use: 'Offshore passages', money: 'Cash', when: 'Before spring', trade: '' }, next: { what: 'Confirm the surveyor', due: '2027-01-13' }, shortlist: ['kestrel'], opened: '2026-10-02T18:22', likes: [] },
    { id: 'sterling', contact: 'sterling', broker: 'priya', stage: 'offer', sale: 's2', brief: { budget: $(2500000), min: 80, max: 95, type: 'Motor yacht', from: 2014, cabins: 4, place: 'Florida', use: 'Guests and staff retreats', money: 'Cash', when: 'January', trade: '' }, next: { what: 'Chase the insurance certificate', due: '2027-01-14' }, shortlist: ['paloma'], opened: '2026-11-11T10:01', likes: ['paloma'] },
  ],

  sellers: [
    { id: 'sl1', contact: 'abara', broker: 'priya', stage: 'new', yacht: 'Thorne 48 Cruiser', year: 2015, length: 48, type: 'Sailing yacht', place: 'Jacksonville, Florida', value: 0, comps: [], next: { what: 'Arrange a visit in Jacksonville', due: '2027-01-15' } },
    { id: 'sl2', contact: 'pruitt', broker: 'theo', stage: 'qualified', yacht: 'Halden 58 Flybridge', year: 2016, length: 58, type: 'Motor yacht', place: 'Stuart, Florida', value: 0, comps: [], next: { what: 'Inspect the yacht and take photos', due: '2027-01-16' } },
    { id: 'sl3', contact: 'vance', broker: 'dana', stage: 'valued', yacht: 'Corrente 72 Pilothouse', year: 2015, length: 72, type: 'Motor yacht', place: 'Hollywood, Florida', value: $(1750000), comps: [{ what: 'Corrente 72, 2014, Palm Beach', price: $(1690000), when: 'Sold October 2026' }, { what: 'Corrente 74, 2016, Tampa', price: $(1890000), when: 'Asking today' }], next: { what: 'Send the listing agreement', due: '2027-01-13' } },
    { id: 'sl4', contact: 'reyes', broker: 'dana', stage: 'sent', yacht: 'Halden 42 Sports Cruiser', year: 2023, length: 42, type: 'Motor yacht', place: 'Coconut Grove, Florida', value: $(685000), comps: [{ what: 'Halden 42, 2022, Miami', price: $(655000), when: 'Sold November 2026' }], listing: 'heron', next: { what: 'Ask Camila to sign the agreement', due: '2027-01-12' } },
    { id: 'sl5', contact: 'ferraro', broker: 'priya', stage: 'signed', yacht: 'Halden 48 Flybridge', year: 2020, length: 48, type: 'Motor yacht', place: 'Naples, Florida', value: $(945000), comps: [], listing: 'wing', next: null },
  ],

  offers: [
    { id: 'o1', listing: 'solenne', buyer: 'halvorsen', by: 'buyer', amount: $(7100000), deposit: 10, conditions: 'Survey, sea trial and loan', at: '2027-01-04T16:10', expires: '2027-01-07T17:00', status: 'countered' },
    { id: 'o2', listing: 'solenne', buyer: 'halvorsen', by: 'seller', amount: $(7700000), deposit: 10, conditions: 'Survey and sea trial', at: '2027-01-06T12:45', expires: '2027-01-11T17:00', status: 'countered', answers: 'o1' },
    { id: 'o3', listing: 'solenne', buyer: 'halvorsen', by: 'buyer', amount: $(7400000), deposit: 10, conditions: 'Survey and sea trial', at: '2027-01-11T15:30', expires: '2027-01-14T17:00', status: 'open', answers: 'o2' },
    { id: 'o4', listing: 'windrose', buyer: 'ferreira', by: 'buyer', amount: $(1090000), deposit: 10, conditions: 'Survey and sea trial', at: '2027-01-11T17:55', expires: '2027-01-13T17:00', status: 'open' },
    { id: 'o5', listing: 'meridian', buyer: 'whitcombe', by: 'buyer', amount: $(1200000), deposit: 10, conditions: 'Survey and sea trial', at: '2026-12-16T10:05', expires: '2026-12-18T17:00', status: 'accepted' },
    { id: 'o6', listing: 'meridian', buyer: 'garrison', by: 'buyer', amount: $(1150000), deposit: 10, conditions: 'Survey and sea trial', at: '2027-01-05T09:15', expires: '2027-01-22T17:00', status: 'backup' },
    { id: 'o7', listing: 'paloma', buyer: 'sterling', by: 'buyer', amount: $(2300000), deposit: 10, conditions: 'Survey and sea trial', at: '2026-12-17T14:20', expires: '2026-12-21T17:00', status: 'accepted' },
  ],

  sales: [
    { id: 's1', listing: 'meridian', buyer: 'whitcombe', form: 'silenceRejects', stage: 'decision', price: $(1200000), accepted: '2026-12-18T14:30', broker: 'dana',
      deadlines: [
        { id: 'd1', kind: 'deposit', name: 'Deposit due', due: '2026-12-23T17:00', owner: 'dana', done: '2026-12-21T11:15', result: 'Received', history: [] },
        { id: 'd2', kind: 'survey', name: 'Survey and sea trial done by', due: '2027-01-08T17:00', owner: 'dana', done: '2027-01-07T16:00', result: 'Both done', history: [] },
        { id: 'd3', kind: 'decision', name: 'Buyer’s decision due', due: '2027-01-15T17:00', owner: 'dana', done: '', history: [{ from: '2027-01-08T17:00', to: '2027-01-15T17:00', why: 'Surveyor was booked until January 6', agreed: 'Both sides, by email', at: '2026-12-29T10:20' }] },
        { id: 'd4', kind: 'closing', name: 'Closing', due: '2027-01-29T12:00', owner: 'dana', done: '', history: [] },
      ],
      deposit: { due: $(120000), holder: 'Our trust account', entries: [{ id: 'p1', what: 'Received', amount: $(120000), at: '2026-12-21', by: 'dana', note: 'Wire from Rosalind Whitcombe' }, { id: 'p2', what: 'Banked', amount: $(120000), at: '2026-12-22', by: 'owen', note: 'Trust account' }] },
      inspection: { surveyor: 'Bayline Marine Survey', yard: 'Harbor Island Boatyard', items: [{ what: 'Sea trial', at: '2027-01-07T09:00', result: 'Reached 31 knots. No alarms.' }, { what: 'Haul-out and survey', at: '2027-01-07T11:30', result: 'Two items: a worn cutlass bearing and a soft spot near the swim platform. Estimate $14,500.' }] },
      checklist: [['Lien search is clear', true], ['Registration or documentation papers', true], ['Loan payoff letter, if there is a loan', true], ['Bill of sale', false], ['Insurance starts on the closing date', false], ['Closing statement signed by a licensed broker', false], ['Keys, manuals and tender papers handed over', false]].map(([t, d], i) => ({ id: `k${i}`, what: t, done: d })),
      people: [['Buyer', 'Rosalind Whitcombe', 'New York'], ['Buyer’s broker', 'Joaquin Bell', 'Cobalt Passage Yachts'], ['Seller', 'Anders Lindqvist', 'Miami Beach'], ['Seller’s broker', 'Dana Whitlock', 'Marlowe Reef'], ['Surveyor', 'Bayline Marine Survey', 'Fort Lauderdale'], ['Closing agent', 'Tradewind Title and Documentation', 'Miami']],
      commission: { rate: 10, otherFirm: { name: 'Cobalt Passage Yachts', share: 50 }, referral: null, house: 40, brokers: [{ id: 'dana', share: 100 }], status: 'expected' },
      log: [['2027-01-07T16:00', 'dana', 'Recorded the survey: two items, estimate $14,500'], ['2026-12-29T10:20', 'dana', 'Moved the buyer’s decision from January 8 to January 15'], ['2026-12-22T15:40', 'owen', 'Confirmed the deposit was banked'], ['2026-12-21T11:15', 'dana', 'Recorded the $120,000 deposit'], ['2026-12-18T14:30', 'dana', 'Offer of $1,200,000 accepted. Sale opened.']] },
    { id: 's2', listing: 'paloma', buyer: 'sterling', form: 'silenceRejects', stage: 'closing', price: $(2300000), accepted: '2026-12-21T11:00', broker: 'theo',
      deadlines: [
        { id: 'd1', kind: 'deposit', name: 'Deposit due', due: '2026-12-24T17:00', owner: 'theo', done: '2026-12-23T10:00', result: 'Received', history: [] },
        { id: 'd2', kind: 'survey', name: 'Survey and sea trial done by', due: '2027-01-04T17:00', owner: 'theo', done: '2027-01-04T13:00', result: 'Both done', history: [] },
        { id: 'd3', kind: 'decision', name: 'Buyer’s decision due', due: '2027-01-06T17:00', owner: 'theo', done: '2027-01-06T09:50', result: 'Accepted in writing', history: [] },
        { id: 'd4', kind: 'closing', name: 'Closing', due: '2027-01-20T12:00', owner: 'theo', done: '', history: [] },
      ],
      deposit: { due: $(230000), holder: 'Our trust account', entries: [{ id: 'p1', what: 'Received', amount: $(230000), at: '2026-12-23', by: 'theo', note: 'Wire from Sterling Family Office' }, { id: 'p2', what: 'Banked', amount: $(230000), at: '2026-12-24', by: 'owen', note: 'Trust account' }] },
      inspection: { surveyor: 'Bayline Marine Survey', yard: 'Harbor Island Boatyard', items: [{ what: 'Sea trial', at: '2027-01-04T09:00', result: 'Clean. Generators tested under load.' }, { what: 'Haul-out and survey', at: '2027-01-04T12:00', result: 'Bottom paint due this year. No other findings.' }] },
      checklist: [['Lien search is clear', true], ['Registration or documentation papers', true], ['Loan payoff letter, if there is a loan', true], ['Bill of sale', true], ['Insurance starts on the closing date', false], ['Closing statement signed by a licensed broker', false], ['Keys, manuals and tender papers handed over', false]].map(([t, d], i) => ({ id: `k${i}`, what: t, done: d })),
      people: [['Buyer', 'Sterling Family Office', 'Chicago'], ['Buyer’s broker', 'Priya Raman', 'Marlowe Reef'], ['Seller', 'Castell Marine Holdings', 'Palm Beach'], ['Seller’s broker', 'Theo Marchetti', 'Marlowe Reef'], ['Closing agent', 'Tradewind Title and Documentation', 'Miami']],
      commission: { rate: 10, otherFirm: null, referral: { name: 'Captain Lionel Sayers', amount: $(10000) }, house: 40, brokers: [{ id: 'theo', share: 50 }, { id: 'priya', share: 50 }], status: 'expected' },
      log: [['2027-01-06T09:50', 'theo', 'Recorded the buyer’s written acceptance'], ['2027-01-04T13:00', 'theo', 'Recorded the survey: no findings'], ['2026-12-24T09:30', 'owen', 'Confirmed the deposit was banked'], ['2026-12-23T10:00', 'theo', 'Recorded the $230,000 deposit'], ['2026-12-21T11:00', 'theo', 'Offer of $2,300,000 accepted. Sale opened.']] },
    { id: 's3', listing: 'oriole', outside: true, buyer: 'delacroix', form: 'silenceAccepts', stage: 'inspection', price: $(590000), accepted: '2027-01-06T13:15', broker: 'priya',
      deadlines: [
        { id: 'd1', kind: 'deposit', name: 'Deposit due', due: '2027-01-12T17:00', owner: 'priya', done: '2027-01-11T14:00', result: 'Received by the other firm', history: [] },
        { id: 'd2', kind: 'survey', name: 'Survey and sea trial done by', due: '2027-01-19T17:00', owner: 'priya', done: '', history: [] },
        { id: 'd3', kind: 'decision', name: 'Buyer’s decision due', due: '2027-01-22T17:00', owner: 'priya', done: '', history: [] },
        { id: 'd4', kind: 'closing', name: 'Closing', due: '2027-02-05T12:00', owner: 'priya', done: '', history: [] },
      ],
      deposit: { due: $(59000), holder: 'Chesapeake Lantern Yachts', entries: [{ id: 'p1', what: 'Received', amount: $(59000), at: '2027-01-11', by: 'priya', note: 'Confirmed by the other firm in writing' }] },
      inspection: { surveyor: 'Not booked yet', yard: 'Severn Slip Yard', items: [{ what: 'Sea trial', at: '2027-01-14T10:00', result: '' }] },
      checklist: [['Lien search is clear', false], ['Registration or documentation papers', false], ['Bill of sale', false], ['Insurance starts on the closing date', false], ['Closing statement signed by a licensed broker', false]].map(([t, d], i) => ({ id: `k${i}`, what: t, done: d })),
      people: [['Buyer', 'Julien Delacroix', 'Atlanta'], ['Buyer’s broker', 'Priya Raman', 'Marlowe Reef'], ['Seller’s broker', 'Marguerite Oyelaran', 'Chesapeake Lantern Yachts']],
      commission: { rate: 10, otherFirm: { name: 'Chesapeake Lantern Yachts', share: 50 }, referral: null, house: 40, brokers: [{ id: 'priya', share: 100 }], status: 'expected' },
      log: [['2027-01-11T14:00', 'priya', 'Recorded that the other firm received the $59,000 deposit'], ['2027-01-06T13:15', 'priya', 'Offer of $590,000 accepted. Sale opened.']] },
    { id: 's4', listing: 'juniper', buyer: null, buyerName: 'Colette Ashworth', form: 'silenceRejects', stage: 'closed', price: $(372000), accepted: '2026-11-09T10:00', closed: '2026-12-11', broker: 'dana', deadlines: [], deposit: { due: $(37200), holder: 'Our trust account', entries: [{ id: 'p1', what: 'Received', amount: $(37200), at: '2026-11-11', by: 'dana', note: '' }, { id: 'p2', what: 'Banked', amount: $(37200), at: '2026-11-12', by: 'owen', note: '' }, { id: 'p3', what: 'Released', amount: $(37200), at: '2026-12-11', by: 'owen', note: 'At closing' }] },
      inspection: { surveyor: 'Bayline Marine Survey', yard: 'Harbor Island Boatyard', items: [] }, checklist: [], people: [['Buyer', 'Colette Ashworth', 'Miami'], ['Seller', 'Tobias Bright', 'Sarasota']], commission: { rate: 10, otherFirm: null, referral: null, house: 40, brokers: [{ id: 'dana', share: 100 }], status: 'paid' }, log: [['2026-12-11T12:20', 'dana', 'Sale closed. Commission earned.']] },
    { id: 's5', listing: 'windrose', buyer: null, buyerName: 'Rufus Adeyemi', form: 'silenceRejects', stage: 'fell', price: $(1120000), accepted: '2026-10-12T15:00', closed: '2026-11-02', reason: 'The buyer rejected the yacht after the survey', broker: 'theo', deadlines: [], deposit: { due: $(112000), holder: 'Our trust account', entries: [{ id: 'p1', what: 'Received', amount: $(112000), at: '2026-10-14', by: 'theo', note: '' }, { id: 'p2', what: 'Banked', amount: $(112000), at: '2026-10-15', by: 'owen', note: '' }, { id: 'p3', what: 'Returned to buyer', amount: $(112000), at: '2026-11-03', by: 'owen', note: 'Rejected in time' }] },
      inspection: { surveyor: 'Bayline Marine Survey', yard: '', items: [] }, checklist: [], people: [['Buyer', 'Rufus Adeyemi', 'Tampa'], ['Seller', 'Chidi Okonkwo', 'St. Petersburg']], commission: { rate: 10, otherFirm: null, referral: null, house: 40, brokers: [{ id: 'theo', share: 100 }], status: 'cancelled' }, log: [['2026-11-02T16:45', 'theo', 'Buyer rejected the yacht in writing. Sale fell through.']] },
  ],

  appointments: [
    { id: 'a1', kind: 'Showing', listing: 'wing', buyer: 'mbeki', broker: 'priya', at: '2027-01-13T10:00', mins: 60, place: 'Naples City Dock', status: 'booked' },
    { id: 'a2', kind: 'Sea trial', listing: 'oriole', buyer: 'delacroix', broker: 'priya', at: '2027-01-14T10:00', mins: 120, place: 'Annapolis', status: 'booked' },
    { id: 'a3', kind: 'Showing', listing: 'tamarind', buyer: 'garrison', broker: 'dana', at: '2027-01-15T11:00', mins: 60, place: 'Key West Bight', status: 'booked' },
    { id: 'a4', kind: 'Showing', listing: 'windrose', buyer: 'yoon', broker: 'theo', at: '2027-01-12T14:00', mins: 60, place: 'St. Petersburg', status: 'booked' },
    { id: 'a5', kind: 'Showing', listing: 'windrose', buyer: 'ferreira', broker: 'theo', at: '2027-01-08T13:00', mins: 60, place: 'St. Petersburg', status: 'attended', interest: 'Strong', note: 'Loved the owner’s cabin. Offer likely.' },
    { id: 'a6', kind: 'Showing', listing: 'solenne', buyer: 'halvorsen', broker: 'dana', at: '2026-12-29T11:00', mins: 90, place: 'Fort Lauderdale', status: 'attended', interest: 'Strong', note: 'Came with a lawyer and asked about charter income.' },
    { id: 'a7', kind: 'Showing', listing: 'meridian', buyer: 'whitcombe', broker: 'dana', at: '2026-12-10T10:00', mins: 60, place: 'Miami Beach', status: 'attended', interest: 'Strong', note: '' },
    { id: 'a8', kind: 'Showing', listing: 'meridian', buyer: 'garrison', broker: 'dana', at: '2026-12-22T15:00', mins: 60, place: 'Miami Beach', status: 'attended', interest: 'Some', note: 'Would take it if the first sale falls through.' },
    { id: 'a9', kind: 'Showing', listing: 'tamarind', buyer: 'yoon', broker: 'dana', at: '2027-01-07T12:00', mins: 60, place: 'Key West Bight', status: 'no-show', note: 'Flight delayed.' },
    { id: 'a10', kind: 'Showing', listing: 'paloma', buyer: 'sterling', broker: 'theo', at: '2026-12-15T10:00', mins: 90, place: 'Key Biscayne', status: 'attended', interest: 'Strong', note: '' },
    { id: 'a11', kind: 'Showing', listing: 'kestrel', buyer: 'delacroix', broker: 'priya', at: '2026-10-09T11:00', mins: 60, place: 'Sarasota', status: 'attended', interest: 'Little', note: 'Wants something bigger.' },
  ],

  /** Trips the firm's charter side has already sold. The broker console reads them and never edits them. */
  charters: [
    { id: 'c1', listing: 'solenne', at: '2027-01-14T10:00', end: '2027-01-14T16:00', what: 'Day charter, 10 guests' },
    { id: 'c2', listing: 'solenne', at: '2027-01-16T12:00', end: '2027-01-16T18:00', what: 'Sunset charter, 8 guests' },
    { id: 'c3', listing: 'solenne', at: '2027-01-22T09:00', end: '2027-01-22T17:00', what: 'Day charter, 10 guests' },
    { id: 'c4', listing: 'meridian', at: '2027-02-06T10:00', end: '2027-02-06T16:00', what: 'Day charter, 6 guests' },
    { id: 'c5', listing: 'meridian', at: '2027-02-13T13:00', end: '2027-02-13T19:00', what: 'Sunset charter, 6 guests' },
  ],

  files: [
    { id: 'f1', name: 'Blue Meridian survey report.pdf', kind: 'Survey', for: 'sale', ref: 's1', access: 'Buyer’s side', by: 'dana', at: '2027-01-08', size: '18.4 MB' },
    { id: 'f2', name: 'Blue Meridian purchase agreement, signed.pdf', kind: 'Contract', for: 'sale', ref: 's1', access: 'Both sides', by: 'dana', at: '2026-12-18', size: '1.2 MB' },
    { id: 'f3', name: 'Blue Meridian lien search.pdf', kind: 'Lien search', for: 'sale', ref: 's1', access: 'Both sides', by: 'dana', at: '2027-01-04', size: '310 KB' },
    { id: 'f4', name: 'Solenne listing agreement, signed.pdf', kind: 'Listing agreement', for: 'listing', ref: 'solenne', access: 'Firm only', by: 'dana', at: '2026-09-21', size: '840 KB' },
    { id: 'f5', name: 'Solenne registration.pdf', kind: 'Registration', for: 'listing', ref: 'solenne', access: 'Firm only', by: 'dana', at: '2026-09-22', size: '220 KB' },
    { id: 'f6', name: 'Solenne engine service, June 2026.pdf', kind: 'Service record', for: 'listing', ref: 'solenne', access: 'Both sides', by: 'dana', at: '2026-09-22', size: '3.1 MB' },
    { id: 'f7', name: 'Paloma bill of sale, draft.pdf', kind: 'Bill of sale', for: 'sale', ref: 's2', access: 'Both sides', by: 'theo', at: '2027-01-11', size: '190 KB' },
    { id: 'f8', name: 'Paloma insurance quote.pdf', kind: 'Insurance', for: 'sale', ref: 's2', access: 'Buyer’s side', by: 'priya', at: '2027-01-09', size: '410 KB' },
    { id: 'f9', name: 'Windrose equipment list.pdf', kind: 'Specification', for: 'listing', ref: 'windrose', access: 'Both sides', by: 'theo', at: '2026-08-31', size: '260 KB' },
  ],
  signing: [
    { id: 'g1', what: 'Night Heron listing agreement', who: 'Camila Reyes', sent: '2027-01-11', state: 'Awaiting signature' },
    { id: 'g2', what: 'Paloma closing statement', who: 'Sterling Family Office', sent: '2027-01-11', state: 'Awaiting signature' },
    { id: 'g3', what: 'Blue Meridian date change', who: 'Rosalind Whitcombe', sent: '2026-12-29', state: 'Signed' },
  ],

  notes: [
    { id: 'n1', on: 'halvorsen', by: 'theo', at: '2027-01-11T15:40', open: true, text: 'Says $7.5M is the ceiling. The lawyer wants the charter bookings honored after closing.' },
    { id: 'n2', on: 'harcourt', by: 'dana', at: '2027-01-08T09:10', open: true, text: 'Would rather sell to someone who keeps the captain on.' },
    { id: 'n3', on: 'harcourt', by: 'dana', at: '2027-01-08T09:12', open: false, text: 'Mentioned a second home purchase closing in March. Ask again next week.' },
    { id: 'n4', on: 'whitcombe', by: 'dana', at: '2027-01-08T17:20', open: true, text: 'Happy with the survey. Wants the swim platform repair taken off the price.' },
  ],
  introductions: [
    { listing: 'solenne', buyer: 'halvorsen', at: '2026-12-29', by: 'dana', how: 'Attended a showing' },
    { listing: 'meridian', buyer: 'whitcombe', at: '2026-12-10', by: 'dana', how: 'Attended a showing' },
    { listing: 'meridian', buyer: 'garrison', at: '2026-12-22', by: 'dana', how: 'Attended a showing' },
    { listing: 'windrose', buyer: 'ferreira', at: '2027-01-08', by: 'theo', how: 'Attended a showing' },
    { listing: 'paloma', buyer: 'sterling', at: '2026-12-15', by: 'theo', how: 'Attended a showing' },
    { listing: 'kestrel', buyer: 'delacroix', at: '2026-10-09', by: 'priya', how: 'Attended a showing' },
  ],
})
