import { formatMoney, sumMoney } from './money'
import { allBookingViews, allYachts, bookableYachts, isLive, isQuote } from './bookings'
import { addDays, formatCalendarDate } from './time'

/**
 * Dashboard selectors.
 *
 * All of the dashboard's arithmetic lives here rather than in the cards, so the
 * same numbers can be reused by the day sheet, the task centre and the reports
 * screen without being recomputed — and so they can be tested without rendering
 * anything. Everything works on booking views, which already carry payment
 * state and readiness.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {import('./bookings').BookingView} BookingView
 */

/**
 * Everything the welcome strip, the cards and the readiness ring need.
 *
 * @param {State} s
 */
export function dashboardSummary(s) {
  const today = s.workspace.today
  const views = allBookingViews(s)
  const departures = views
    .filter((v) => v.date === today && isLive(v.booking))
    .sort((a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at))
  const staffed = departures.filter((v) => !v.crewPending).length
  const ready = departures.filter((v) => v.ready).length

  return {
    departures,
    staffed,
    unstaffed: departures.length - staffed,
    ready,
    readyPercent: departures.length ? Math.round((ready / departures.length) * 100) : 0,
    guests: departures.reduce((total, v) => total + v.guests, 0),
    bookedRevenue: sumMoney(departures.map((v) => v.total)),
    openQuotes: views.filter((v) => isQuote(v.booking) && ['draft', 'sent'].includes(v.booking.quote?.state ?? '')).length,
    yachtsInService: s.yachts.filter((y) => y.status === 'active').length,
    // Drafts aren't in the fleet yet and retired hulls have left it.
    yachtsTotal: bookableYachts(s).length,
    upcomingFlagged: views.filter((v) => v.flagged && isLive(v.booking) && v.date > today),
  }
}

/**
 * The operations queue: what will stop a boat leaving today, then anything
 * further out that already needs a human decision (re-accommodation). Ordered
 * by departure, so one trip's tasks stay together — which is how staff work
 * through them.
 *
 * @param {BookingView[]} departures
 * @param {BookingView[]} upcomingFlagged
 */
export function operationsTasks(departures, upcomingFlagged = []) {
  /** @type {{ id: string, bookingId: string, title: string, detail: string, icon: import('../ui/Icon').IconName }[]} */
  const tasks = []

  for (const v of departures) {
    const when = `${v.yacht?.name} · ${v.timeLabel} ${v.zone}`
    if (v.crewPending) {
      const roles = v.checks.find((c) => c.id === 'crew')?.label.replace(' not confirmed', '') ?? 'Captain'
      tasks.push({ id: `${v.id}:crew`, bookingId: v.id, title: `Confirm ${roles.toLowerCase()}`, detail: when, icon: 'users' })
    }
    if (v.outstanding.amount_cents > 0) {
      tasks.push({
        id: `${v.id}:balance`,
        bookingId: v.id,
        title: v.paymentLabel === 'Balance overdue' ? 'Collect overdue balance' : 'Collect outstanding balance',
        detail: `${v.id} · ${formatMoney(v.outstanding)}`,
        icon: 'money',
      })
    }
    if (!v.documentsComplete) {
      tasks.push({ id: `${v.id}:documents`, bookingId: v.id, title: 'Chase unsigned documents', detail: `${v.customer?.name} · ${v.id}`, icon: 'book' })
    }
    if (v.flagged) {
      tasks.push({ id: `${v.id}:reaccommodation`, bookingId: v.id, title: 'Re-accommodate guests', detail: when, icon: 'warning' })
    }
  }

  for (const v of upcomingFlagged) {
    tasks.push({
      id: `${v.id}:reaccommodation`,
      bookingId: v.id,
      title: 'Re-accommodate guests',
      detail: `${v.yacht?.name} · ${v.dateLabel} · ${v.id}`,
      icon: 'warning',
    })
  }

  return tasks
}

/**
 * Booked revenue per hull for today, in fleet order, with the bar height each
 * one should draw at. Every yacht appears even at zero — an empty hull is the
 * point of the chart.
 *
 * @param {BookingView[]} departures
 * @param {State['yachts']} yachts
 * @param {number} maxHeight Pixel height of the tallest bar.
 */
export function revenueByYacht(departures, yachts, maxHeight = 85) {
  const rows = yachts.map((yacht) => ({
    name: yacht.name,
    revenue: sumMoney(
      departures.filter((v) => v.booking.yachtId === yacht.id).map((v) => v.total),
      'usd',
    ),
  }))

  const peak = Math.max(1, ...rows.map((r) => r.revenue.amount_cents))

  return rows.map((row) => ({
    ...row,
    height: Math.max(5, Math.round((row.revenue.amount_cents / peak) * maxHeight)),
  }))
}

/**
 * Monday to Saturday of the week containing `today`, for the schedule strip.
 *
 * @param {string} today
 */
export function weekStrip(today) {
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay()
  const monday = addDays(today, -((weekday + 6) % 7))
  return Array.from({ length: 6 }, (_, i) => {
    const date = addDays(monday, i)
    return {
      date,
      day: formatCalendarDate(date, 'dow'),
      number: date.slice(8),
    }
  })
}

/** "September 2026" @param {string} today */
export function monthLabel(today) {
  return formatCalendarDate(today, 'month')
}

/**
 * The fleet as photographs: yachts that sell or soon will, in service first,
 * then drafts — a retired hull isn't part of the picture any more.
 *
 * @param {State} s
 * @param {number} [count]
 */
export function fleetInView(s, count = 4) {
  const yachts = allYachts(s).filter((y) => y.status !== 'retired')
  return [...yachts.filter((y) => y.status === 'active'), ...yachts.filter((y) => y.status !== 'active')].slice(0, count)
}

/**
 * Where the boats are kept: each home marina with the yachts based there and
 * how many of them are in service. Yachts with no home marina are grouped
 * together, so none goes missing.
 *
 * @param {State} s
 */
export function fleetLocations(s) {
  /** @type {Map<string, { id: string, name: string, photo: string | null, yachts: ReturnType<typeof allYachts>, active: number }>} */
  const groups = new Map()
  for (const y of allYachts(s).filter((x) => x.status !== 'retired')) {
    const key = y.marinaId ?? ''
    let group = groups.get(key)
    if (!group) {
      const marina = s.marinas.find((m) => m.id === y.marinaId)
      group = { id: key || 'unplaced', name: y.marina || 'No home marina set', photo: /** @type {{ photo?: string | null } | undefined} */ (marina)?.photo ?? null, yachts: [], active: 0 }
      groups.set(key, group)
    }
    group.yachts.push(y)
    if (y.status === 'active') group.active += 1
  }
  return [...groups.values()]
}
