import { zonedInstant } from '../domain/time'
import { DEFAULT_SETTINGS } from '../domain/widgets'

/**
 * Booking widgets on the sample workspace (domain/widgets.js): a published
 * item grid of everything on sale, a published book button for the sunset
 * trips, and a calendar still in draft. Connected, the console starts with
 * none of these and loads the company's own (api/widgets.js).
 */

const TZ = 'America/New_York'
const CREATED = zonedInstant('2026-08-20', '11:30', TZ)
const PUBLISHED = zonedInstant('2026-08-21', '09:00', TZ)

/** KokomoYachts' own look (workspace.branding), as a widget keeps it. */
const KOKOMO = {
  brandName: 'KokomoYachts',
  logoUrl: '',
  primaryColor: '#1f4fbf',
  accentColor: '#0f9d8a',
  textColor: '',
  backgroundColor: '',
  fontFamily: 'DM Sans',
  cornerRadius: 14,
  buttonStyle: /** @type {const} */ ('pill'),
}

/**
 * @param {Partial<import('../domain/widgets').Widget> & Pick<import('../domain/widgets').Widget, 'id' | 'name' | 'type' | 'publicKey' | 'status'>} w
 * @param {Partial<import('../domain/widgets').WidgetSettings>} [settings]
 * @returns {import('../domain/widgets').Widget}
 */
const widget = (w, settings = {}) => ({
  settings: { ...DEFAULT_SETTINGS, ...settings },
  branding: KOKOMO,
  allowedOrigins: [],
  offeringIds: [],
  publishedAt: w.status === 'draft' ? null : PUBLISHED,
  disabledAt: null,
  createdBy: 'Hasnat Siddiqui',
  createdAt: CREATED,
  updatedAt: PUBLISHED,
  ...w,
})

export const widgets = [
  widget(
    { id: 'widget-grid', name: 'Website booking grid', type: 'item_grid', publicKey: 'wgt_kokomo-grid-sample-0001', status: 'published', allowedOrigins: ['https://kokomoyachts.example', 'http://localhost:3000'] },
    {
      buttonLabel: 'Book now',
      bookingQuestions: [
        { id: 'occasion', label: 'Celebrating anything?', type: 'select', required: false, options: ['Birthday', 'Anniversary', 'Proposal', 'Just because'], helpText: 'We’ll have something ready.' },
        { id: 'dietary', label: 'Allergies or dietary needs', type: 'textarea', required: false, options: [], helpText: '' },
      ],
    },
  ),
  widget(
    { id: 'widget-sunset', name: 'Sunset book button', type: 'book_button', publicKey: 'wgt_kokomo-sunset-button-02', status: 'published', offeringIds: ['serenity-sunset', 'wanderlust-sunset'] },
    { buttonLabel: 'Book a sunset cruise', categoryLabels: { sunset: 'Sunset cruises' } },
  ),
  widget(
    { id: 'widget-calendar', name: 'Half-day calendar', type: 'calendar', publicKey: 'wgt_kokomo-calendar-draft-03', status: 'draft', offeringIds: ['serenity-half-day', 'wanderlust-half-day'] },
    { showDescriptions: false, embedHeight: 820 },
  ),
]

/** The cover each region shows on a widget's first step. */
export const regionPhotos = [
  {
    regionId: 'gulf-coast',
    media: [{ id: 'gulf-coast-cover', file: 'marina-sarasota', url: /** @type {string | null} */ (null), src: /** @type {string | null} */ (null), category: '', caption: 'Marina Jack, Sarasota', alt: 'Boats and palms at a Sarasota marina', hero: true }],
  },
]
