import { DEFAULT_SETTINGS } from '../../../../domain/widgets'

/**
 * A widget being edited: what the form holds, and what a save sends.
 *
 * @typedef {import('../../../../domain/widgets').Widget} Widget
 * @typedef {import('../../../../domain/widgets').WidgetInput} WidgetInput
 * @typedef {import('../../../../domain/widgets').BookingQuestion & { fresh?: boolean }} DraftQuestion
 * @typedef {Omit<WidgetInput, 'allowedOrigins' | 'settings'> & {
 *   chosen: boolean,
 *   originsText: string,
 *   settings: Omit<WidgetInput['settings'], 'bookingQuestions'> & { bookingQuestions: DraftQuestion[] },
 * }} WidgetDraft
 */

/**
 * The form for a widget — or, for a new one, KokomoYachts' own look and, when
 * it comes from a booking flow, that flow's items.
 *
 * @param {Widget | null} widget
 * @param {{ branding: { primary: string, accent: string, font: string, radius: number, buttonStyle: string }, company: string }} workspace
 * @param {{ name?: string, offeringIds?: string[] }} [seed]
 * @returns {WidgetDraft}
 */
export function toDraft(widget, workspace, seed = {}) {
  if (widget) {
    return {
      name: widget.name,
      type: widget.type,
      chosen: widget.offeringIds.length > 0,
      offeringIds: [...widget.offeringIds],
      settings: { ...widget.settings, categoryLabels: { ...widget.settings.categoryLabels }, bookingQuestions: widget.settings.bookingQuestions.map((q) => ({ ...q, options: [...q.options] })) },
      branding: { ...widget.branding },
      originsText: widget.allowedOrigins.join('\n'),
    }
  }
  const b = workspace.branding
  return {
    name: seed.name ?? '',
    type: 'item_grid',
    chosen: Boolean(seed.offeringIds?.length),
    offeringIds: seed.offeringIds ?? [],
    settings: { ...DEFAULT_SETTINGS, categoryLabels: {}, bookingQuestions: [] },
    branding: {
      brandName: workspace.company,
      logoUrl: '',
      primaryColor: b.primary,
      accentColor: b.accent,
      textColor: '',
      backgroundColor: '',
      fontFamily: b.font,
      cornerRadius: Math.min(32, b.radius),
      buttonStyle: b.buttonStyle === 'pill' ? 'pill' : 'filled',
    },
    originsText: '',
  }
}

/**
 * What a save sends.
 *
 * @param {WidgetDraft} d
 * @returns {WidgetInput}
 */
export function fromDraft(d) {
  return {
    name: d.name,
    type: d.type,
    offeringIds: d.chosen ? d.offeringIds : [],
    settings: { ...d.settings, bookingQuestions: d.settings.bookingQuestions.map(({ fresh, ...q }) => (void fresh, q)) },
    branding: d.branding,
    allowedOrigins: d.originsText
      .split(/[\s,]+/)
      .map((o) => o.trim())
      .filter(Boolean),
  }
}
