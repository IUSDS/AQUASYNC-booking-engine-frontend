/**
 * Where each part of the console comes from, and how it differs from the
 * products in `broker/knowlege/references`. Every claim about another company
 * is from its public pages, as written up there or in `plan/01`. Nobody's
 * product was tested, so a missing claim is "not described", never "missing".
 */

/** The first five have full notes. The last three were read more lightly, so silence about them means "not checked". */
export const PRODUCTS = [
  { key: 'yachtone', name: 'YachtOne', deep: true, url: 'https://www.yachtone.io/yacht-deal-pipeline', what: 'Website, CRM and pipelines for US brokerages', price: '$500 a month, or $850 with pipelines and broker logins', took: 'Separate buyer and seller boards, and contract dates with an owner' },
  { key: 'yachtflow', name: 'YachtFlow', deep: true, url: 'https://yachtflow.io/en/solutions/courtier', what: 'French CRM for sales and charter brokers', price: '€79 to €229 a month at launch prices', took: 'One yacht record for sale and charter, and three levels of file access' },
  { key: 'yatzo', name: 'Yatzo Pro', deep: true, url: 'https://yatzo.com/pro', what: 'Broker dashboard on the Yatzo marketplace', price: 'Free, then €249 or €999 a month', took: 'A plain reason beside each match, and fast listing import' },
  { key: 'keelson', name: 'Keelson', deep: true, url: 'https://keelsonintelligence.com/for/yacht-brokers/', what: 'AI desk that answers and books new enquiries', price: '$795 a month for one broker, $1,495 for five', took: 'A queue for what needs a person, and routing by type of enquiry' },
  { key: 'yachtvara', name: 'Yachtvara', deep: true, url: 'https://www.yachtvara.com/yacht-charter-proposal-software', what: 'Proposal tool for charter brokers, not sales', price: 'Free, then $59 or $149 a month', took: 'A client link that shows when it was opened, and private notes that stay private' },
  { key: 'seaventis', name: 'Seaventis', deep: false, url: 'https://www.seaventis.com/en/yacht-platform-features/sales-deals', what: 'The fullest description of a yacht sale we found', price: 'Not noted', took: 'Our benchmark for running a whole sale' },
  { key: 'supasailing', name: 'SupaSailing', deep: false, url: 'https://supasailing.com/solutions/sales-broker', what: 'Yacht software with portal publishing and signing', price: 'Not noted', took: 'Publishing through the NautiX format' },
  { key: 'yatco', name: 'YATCO BOSS', deep: false, url: 'https://blog.yatco.com/yatco-launches-boss-2-0-and-buoy-ai', what: 'CRM, AI and market data on YATCO’s own network', price: 'Not noted', took: 'A clear limit: we don’t compete on market data' },
]

export const KINDS = {
  lead: { name: 'Stands out', text: 'We didn’t find it described in any product we read' },
  built: { name: 'Built on others', text: 'The idea came from another product, and we changed it' },
  same: { name: 'Market standard', text: 'Buyers will expect it, so it won’t win a customer alone' },
  behind: { name: 'Others lead', text: 'At least one product does more than we plan to at first' },
}

/**
 * `they` holds what each product describes: `yes`, or `part` when it covers
 * only some of it. `chip` and `note` replace the default wording.
 */
export const FEATURES = [
  {
    id: 'queue', name: 'Needs a person', area: 'Today', to: '/', release: 1, kind: 'built', from: 'Keelson',
    idea: 'Keelson’s manager screen lists the enquiries its AI has passed to a person, with the reason for each.',
    ours: 'One queue for enquiries, offers, visits and contract dates that have passed. The longest wait is at the top.',
    limit: 'Keelson’s AI answers people first. Ours depends on brokers replying.',
    they: { keelson: ['yes', 'A “Needs a person” queue with the reason and a button to take over'], yachtone: ['part', 'A morning email with tasks due, tasks overdue and sales closing within seven days'], yachtflow: ['part', 'A dashboard with tasks, meetings and notifications'] },
  },
  {
    id: 'course', name: 'On the way to closing', area: 'Today', to: '/', release: 1, kind: 'built', from: 'YachtOne',
    idea: 'YachtOne turns each contract date into a task with an owner.',
    ours: 'Every sale’s dates share one four-week line, so a week with three deadlines is easy to spot.',
    limit: 'It’s a clearer view of the same dates, not new information.',
    they: { yachtone: ['part', 'Dates as tasks, and a morning email of sales closing soon'], seaventis: ['part', 'Reminders and milestones on each sale'] },
  },
  {
    id: 'enquiries', name: 'Every enquiry has an owner', area: 'Enquiries', to: '/enquiries/e1', release: 1, kind: 'built', from: 'Keelson',
    idea: 'Keelson sends each type of enquiry to a different person. YachtOne picks the named broker, then the listing broker.',
    ours: 'It shows who owns the enquiry, why it went to them and how long the person has waited. It also recognizes people you already know, including charter guests.',
    limit: 'YachtOne and Keelson already take in YachtWorld leads. Ours arrive from the firm’s own forms or are typed in until release 2.',
    they: { keelson: ['yes', 'One inbox for all sources, with routing rules for brokerages'], yachtone: ['yes', 'Inbox with source, boat, broker and read or unread. It says it leaves out response-time scoring'], yatzo: ['part', 'Leads that appear to come from its own marketplace'], yatco: ['part', 'Leads from its own network'] },
  },
  {
    id: 'reply', name: 'Reply drafted from facts', area: 'Enquiries', to: '/enquiries/e1', release: 2, kind: 'built', from: 'Keelson',
    idea: 'Keelson’s AI answers from the listing data, and its pictures show a source under each fact.',
    ours: 'The draft uses the same kind of facts, but a broker checks and sends it. Nothing goes to a buyer by itself.',
    limit: 'Keelson says it replies within 60 seconds, day and night. Ours waits for a person.',
    they: { keelson: ['yes', 'Automatic replies by text and email, with a source for each fact'], yachtone: ['part', 'A paid website chat and phone assistant. Its writing tool drafts listings, not replies'] },
  },
  {
    id: 'listings', name: 'Listings at a glance', area: 'Listings', to: '/listings', release: 1, kind: 'same',
    idea: 'Every sales product keeps a list of yachts. Yatzo Pro’s also shows a score and a lead count for each.',
    ours: 'Each yacht shows days on the market, enquiries, showings and when its agreement ends. There’s no unexplained score.',
    limit: 'Useful, but nobody will switch for it.',
    they: { yachtone: ['yes', 'One inventory, combining manual entries with marketplace and MLS feeds'], yachtflow: ['yes', 'Yacht records with specs, media and rates'], yatzo: ['yes', 'Table with status, price, score and leads'], seaventis: ['yes', 'Listing records'], supasailing: ['yes', 'Listing records'], yatco: ['yes', 'Listings on its own network'] },
  },
  {
    id: 'import', name: 'Import listings from a file', area: 'Listings', to: '/listings', release: 1, kind: 'same',
    idea: 'Yatzo Pro finds a broker’s existing listings to claim. YachtOne imports from older systems.',
    ours: 'Every row is checked before anything is saved, and the problem rows say what’s wrong.',
    limit: 'We start with files. YachtOne names BoatWizard, YATCO and HubSpot as sources it can import from.',
    they: { yatzo: ['yes', 'Fleet import, plus a tool that finds listings to claim'], yachtone: ['yes', 'From BoatWizard, YATCO, HubSpot and spreadsheets'], yachtflow: ['yes', 'From files and industry tools, depending on the plan'] },
  },
  {
    id: 'launch', name: 'Ready to launch?', area: 'A listing', to: '/listings/heron', release: 1, kind: 'built', from: 'YachtOne',
    idea: 'YachtOne’s seller board has stages called “Listing Prep” and “Photos & Specs”.',
    ours: 'The console names each missing item and won’t put the yacht live until it’s there, including the signed agreement.',
    limit: 'Some firms will want to skip a check. We don’t have a rule for that yet.',
    they: { yachtone: ['part', 'Stages that a broker moves by hand'], seaventis: ['part', 'A listing pipeline'] },
  },
  {
    id: 'fit', name: 'Buyers this could suit', area: 'A listing', to: '/listings/solenne', release: 2, kind: 'built', from: 'YachtFlow',
    idea: 'YachtFlow shows a match percentage. Yatzo Pro puts a plain sentence beside its score.',
    ours: 'We kept the sentence and dropped the score: “Within budget. 4 ft shorter than asked.” What doesn’t fit is shown too.',
    limit: 'It’s only as good as the brief a broker writes down.',
    they: { yachtflow: ['yes', 'A match percentage. How it’s worked out isn’t stated'], yatzo: ['yes', 'Alerts for new matches, and a lead score with a one-line reason'], keelson: ['part', 'Tells buyers about new arrivals that match'], seaventis: ['yes', 'Matches buyers and yachts'], yatco: ['yes', 'Matches across its whole network'] },
  },
  {
    id: 'agreement', name: 'Listing agreement dates', area: 'A listing', to: '/listings/solenne/agreement', release: 1, kind: 'lead',
    idea: 'This comes from a standard Florida listing form, not from another product.',
    ours: 'It tracks the renewal, the last day to give notice and how long you’re still owed commission after the agreement ends.',
    limit: 'We read published copies of the forms. A working broker needs to check the current editions.',
    they: { yachtone: ['part', 'Stages for agreement sent and signed, with no dates described'], yachtflow: ['part', 'Agreements linked to a contact'] },
  },
  {
    id: 'interest', name: 'Offers, step by step', area: 'A listing', to: '/listings/solenne/interest', release: 1, kind: 'built', from: 'Seaventis',
    idea: 'Seaventis describes an offer history. YachtOne and YachtFlow treat an offer as a stage of the deal.',
    ours: 'Each offer and counter stays exactly as it was sent. A second buyer can wait as a backup and step in if the sale fails.',
    limit: 'Seaventis may do much of this. We haven’t used it.',
    they: { seaventis: ['yes', 'Offer history'], yachtone: ['part', '“Offer” and “Negotiation” stages'], yachtflow: ['part', 'A “Negotiation” tab'] },
  },
  {
    id: 'shown', name: 'Shown register', area: 'A listing', to: '/listings/solenne/shown', release: 1, kind: 'built', from: 'YachtOne',
    idea: 'YachtOne keeps a dated record of every contact and presents it as evidence in commission disputes. A standard listing form can require the list within days.',
    ours: 'A showing that took place adds the buyer by itself. The list belongs to the yacht and its agreement, and exports in one step.',
    limit: 'Showings that nobody books in the console won’t be on it.',
    they: { yachtone: ['part', 'A dated record on each contact, not a list for each yacht'], seaventis: ['part', 'Records showings'] },
  },
  {
    id: 'charter', name: 'Sale and charter on one yacht', area: 'A listing', to: '/listings/solenne/charters', release: 1, kind: 'built', from: 'YachtFlow',
    idea: 'YachtFlow keeps sale and charter rates and availability in one yacht record.',
    ours: 'The trips here are real bookings from the Aquasync charter console, where guests book and pay for themselves.',
    limit: 'It only helps firms that also charter with Aquasync. We didn’t check Seaventis or SupaSailing for this.',
    they: { yachtflow: ['yes', 'Sale and charter rates, media and availability in one record'], yachtone: ['part', 'A separate charter board'], yachtvara: ['part', 'Charter only. Availability is a log of requests, not live'] },
  },
  {
    id: 'publishing', name: 'Where it’s advertised', area: 'A listing', to: '/listings/solenne/publishing', release: 1, kind: 'behind',
    idea: 'YachtFlow shows the status of each portal. SupaSailing publishes through NautiX.',
    ours: 'It lists every site and warns when a price has changed since a site was last updated.',
    limit: 'Brokers still update each outside site by hand. Direct publishing comes in release 2 and needs agreements with the networks.',
    they: { yachtflow: ['yes', 'Scheduled publishing through Open Marine and NautiX, with status for each portal'], supasailing: ['yes', 'Publishing through NautiX'], yatco: ['yes', 'Owns its own network'], yatzo: ['part', 'Its own marketplace and a BoatFace feed. Our notes disagree on whether it publishes elsewhere'], yachtone: ['part', 'Feeds the firm’s own website from marketplaces'] },
  },
  {
    id: 'update', name: 'Update for the owner', area: 'A listing', to: '/listings/solenne/update', release: 2, kind: 'built', from: 'YachtOne',
    idea: 'YachtOne emails brokers a monthly summary of views and enquiries for their listings.',
    ours: 'This one is written for the owner: activity, what buyers said and what happens next. Buyers’ names are left out.',
    limit: 'Seaventis describes a full owner portal. Ours is one page that a broker sends.',
    they: { yachtone: ['part', 'A monthly summary for the broker, not the owner'], seaventis: ['yes', 'An owner portal'] },
  },
  {
    id: 'buyers', name: 'Buyer board', area: 'Buyers', to: '/buyers', release: 1, kind: 'built', from: 'YachtOne',
    idea: 'YachtOne has separate buyer and seller boards with real yacht stages. It was the best starting point of the five.',
    ours: 'Our board stops at the offer. After that, the card shows the sale’s own stage, so the two can’t disagree.',
    limit: 'YachtOne lets firms add and rename stages. Ours are fixed at first.',
    they: { yachtone: ['yes', 'Ten buyer stages, from lead to sold'], yachtflow: ['yes', 'Deals table with four stages'], yatzo: ['part', 'A pipeline. Its stages aren’t shown'], keelson: ['part', 'A lead queue only'], seaventis: ['yes', 'Buyer records and pipeline'], supasailing: ['yes', 'Sales pipeline'], yatco: ['part', 'CRM and leads'] },
  },
  {
    id: 'matches', name: 'Shortlist link for the buyer', area: 'A buyer', to: '/buyers/mbeki', release: 2, kind: 'built', from: 'Yachtvara',
    idea: 'Yachtvara sends charter clients a live page and tells the broker when it’s opened or approved.',
    ours: 'The same idea for buying. A buyer can like a yacht, and the page says plainly that a like isn’t an offer.',
    limit: 'Yachtvara’s page also has an itinerary and about 30 currencies. Ours is simpler.',
    they: { yachtvara: ['yes', 'Live proposal links with opened and approval alerts'], yachtflow: ['yes', 'Shortlists sent to buyers'] },
  },
  {
    id: 'notes', name: 'Private notes', area: 'Contacts', to: '/contacts/kapoor', release: 1, kind: 'built', from: 'Yachtvara',
    idea: 'Yachtvara keeps notes and reasoning out of anything the client sees.',
    ours: 'A note can also be private inside the firm. Then only the person who wrote it can read it.',
    limit: 'A firm’s owner may want to read everything. That’s still to be decided.',
    they: { yachtvara: ['yes', 'Private notes stay hidden from the client'], yachtone: ['part', 'Can limit a principal to the broker who owns the contact'], yachtflow: ['part', 'Private, agency or shared, for each yacht or deal'] },
  },
  {
    id: 'clash', name: 'Showings that avoid charters', area: 'Calendar', to: '/calendar', release: 1, kind: 'lead',
    idea: 'Keelson books showings into a broker’s calendar. Its pages don’t describe checking whether the yacht itself is busy.',
    ours: 'The console checks the yacht’s own charters and the time needed between trips, then offers the next free time.',
    limit: 'It doesn’t read Google or Outlook calendars until release 2, and Keelson does now. We didn’t check Seaventis or SupaSailing for charter clashes.',
    they: { keelson: ['part', 'Books showings and sea trials into Google Calendar or Outlook, and arranges survey logistics'], yachtflow: ['part', 'An availability calendar for each yacht. No clash check described'], yachtone: ['part', 'Outlook calendar sync'], seaventis: ['part', 'Records showings'] },
  },
  {
    id: 'silence', name: 'What silence means', area: 'A sale', to: '/sales/s1', release: 1, kind: 'lead',
    idea: 'YachtOne gives each contract date an owner. The rest comes from reading the contract forms.',
    ours: 'It says what happens if nobody acts. On the US forms we read, a silent buyer has rejected the yacht. On the older MYBA form, they’ve accepted it.',
    limit: 'The wording needs a lawyer’s check. The console never changes a sale by itself when a date passes.',
    they: { yachtone: ['part', 'Dates become tasks with an owner'], seaventis: ['part', 'Reminders and milestones'] },
  },
  {
    id: 'deposit', name: 'Deposit record', area: 'A sale', to: '/sales/s1', release: 1, kind: 'built', from: 'Seaventis',
    idea: 'Seaventis describes an escrow record. YachtOne records a deposit without holding the money.',
    ours: 'Received and banked are separate entries, and only a licensed broker can record them.',
    limit: 'No money moves through it. YachtFlow takes payments through Stripe.',
    they: { seaventis: ['yes', 'Escrow record'], yachtone: ['part', 'A deposit field and receipt'], yachtflow: ['part', 'Deposit and balance, paid through Stripe'] },
  },
  {
    id: 'after', name: 'Charters after closing', area: 'A sale', to: '/sales/s1/charters', release: 1, kind: 'lead',
    idea: 'This comes from joining the two Aquasync consoles. We found no other product to borrow it from.',
    ours: 'If the yacht has trips booked after it changes hands, the sale lists each one before closing.',
    limit: 'It points out the problem. People still have to agree what happens to those guests.',
    they: {},
  },
  {
    id: 'split', name: 'Commission split', area: 'A sale', to: '/sales/s1/commission', release: 1, kind: 'built', from: 'Seaventis', chip: 'Also in Seaventis', note: 'One product we read already describes it',
    idea: 'None of the five products in the main notes describes splits. Seaventis has a “multi-tier” commission engine.',
    ours: 'Between firms, then referral, then the house and its brokers. It must add up to the cent, and every change needs a reason.',
    limit: 'Seaventis describes this too, so we shouldn’t sell it as unique.',
    they: { seaventis: ['yes', 'A “multi-tier” commission engine, with commission invoices'], supasailing: ['part', 'Referral commission'] },
  },
  {
    id: 'sellers', name: 'Seller board', area: 'Sellers', to: '/sellers', release: 1, kind: 'built', from: 'YachtOne',
    idea: 'YachtOne follows an owner from first contact to a signed agreement and beyond.',
    ours: 'Signing the agreement opens the listing with everything already filled in. The board ends there, and the listing takes over.',
    limit: 'YachtOne’s board continues to sold in one view. Ours is split across two pages.',
    they: { yachtone: ['yes', 'Twelve seller stages, from lead to sold'], seaventis: ['part', 'Seller records'] },
  },
  {
    id: 'files', name: 'Who can open each file', area: 'Documents', to: '/documents', release: 1, kind: 'built', from: 'YachtFlow',
    idea: 'YachtFlow has three levels: private, agency, and shared with one other broker.',
    ours: 'Access is set for each file, by side of the sale. A survey starts out private to the buyer’s side.',
    limit: 'Sharing with a broker at another firm comes in release 2. YachtFlow has it now.',
    they: { yachtflow: ['yes', 'Three levels for each yacht or deal, with a secure link for one co-broker'], yachtone: ['part', 'Documents on each deal'] },
  },
  {
    id: 'signing', name: 'Signing', area: 'Documents', to: '/documents', release: 2, kind: 'same',
    idea: 'YachtFlow, Seaventis and SupaSailing all describe electronic signing.',
    ours: 'It uses the firm’s own templates and shows who hasn’t signed yet.',
    limit: 'Theirs is described today. Ours is planned for release 2.',
    they: { yachtflow: ['yes', 'With text-message checks, on its top plan only'], seaventis: ['yes', 'Electronic signing'], supasailing: ['yes', 'Electronic signing'] },
  },
  {
    id: 'reports', name: 'Reports', area: 'Reports', to: '/reports', release: 2, kind: 'built', from: 'Keelson',
    idea: 'Keelson reports typical first response and how many people turn up, by source and by salesperson.',
    ours: 'We follow the whole path from enquiry to closing, including days to sell and why buyers were lost.',
    limit: 'It needs months of a firm’s own records before the figures mean much.',
    they: { keelson: ['yes', 'First response, contact, appointment and show rates'], yachtone: ['part', 'A weekly summary and website visitor reports, with no response-time scoring'] },
  },
  {
    id: 'people', name: 'Everyone sees the firm’s work', area: 'Settings', to: '/firm', release: 1, kind: 'built', from: 'YachtOne', chip: 'Unlike YachtOne', note: 'We chose a different answer to the same question',
    idea: 'On YachtOne, brokers see only their own work, and separate logins need the $850 plan.',
    ours: 'Every broker gets the full console. Private notes, licensed actions and firm settings are the exceptions.',
    limit: 'Larger firms may ask for the YachtOne way.',
    they: { yachtone: ['part', 'Admins see everything, brokers see their own'], yachtflow: ['part', 'Roles filter access. Their names aren’t given'], yatzo: ['part', 'Team management on the €999 plan'], yachtvara: ['part', 'Shared trips from the $149 plan'] },
  },
  {
    id: 'page', name: 'Public listing page', area: 'What clients see', to: '/public/solenne', release: 1, kind: 'same',
    idea: 'YachtOne builds whole brokerage websites. Yatzo Pro has its own marketplace.',
    ours: 'One page for each yacht. Its form lands in the console with an owner already chosen.',
    limit: 'It isn’t a full website, and it doesn’t follow visitors the way YachtOne does.',
    they: { yachtone: ['yes', 'Custom website with visitor tracking'], yatzo: ['yes', 'Listings on its marketplace'], yatco: ['yes', 'Listings on its network'] },
  },
  {
    id: 'valuation', name: 'Valuation form', area: 'What clients see', to: '/valuation', release: 1, kind: 'behind',
    idea: 'YATCO BOSS has pricing tools and market data. Yatzo Pro makes comparable market reports.',
    ours: 'The form brings in owners who might sell, with their yacht’s details. A broker sets the figure.',
    limit: 'We have no market prices, so we don’t suggest a value. YATCO owns that data.',
    they: { yatco: ['yes', 'Pricing tools and market data'], yatzo: ['part', 'Comparable market reports. The data source isn’t stated'], yachtone: ['part', 'A “Vessel Evaluation & Pricing” stage'] },
  },
]

export const featureOf = (/** @type {string} */ id) => FEATURES.find((f) => f.id === id)

/** The words on a chip: the finding itself, not a label for it. */
export const chipText = (/** @type {any} */ f) => f.chip ?? (f.kind === 'built' ? `Built on ${f.from}` : KINDS[f.kind].name)

export const STATES = { yes: 'Yes', part: 'Partly', no: 'Not described', unknown: 'Not checked' }

/** What one product says about one feature. @returns {{ state: keyof typeof STATES, text: string }} */
export function claimOf(f, product) {
  const said = f.they[product.key]
  if (said) return { state: said[0], text: said[1] }
  return { state: product.deep ? 'no' : 'unknown', text: '' }
}
