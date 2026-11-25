/**
 * An event as an iCalendar file (RFC 5545) — what "Add to calendar" hands
 * every calendar app. Times go out in UTC, so the app shows them in its own
 * zone; text is escaped and long lines folded as the format asks.
 *
 * @param {{ uid: string, title: string, starts: string, ends: string, location?: string, description?: string, url?: string }} e
 * @returns {string}
 */
export function calendarEvent(e) {
  const stamp = (/** @type {string} */ iso) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const text = (/** @type {string} */ t) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
  // Lines longer than 75 octets continue on the next line after a space.
  const fold = (/** @type {string} */ line) => line.match(/.{1,73}/g)?.join('\r\n ') ?? line
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AquaSync//Booking//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${e.uid}`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(e.starts)}`,
    `DTEND:${stamp(e.ends)}`,
    `SUMMARY:${text(e.title)}`,
    ...(e.location ? [`LOCATION:${text(e.location)}`] : []),
    ...(e.description ? [`DESCRIPTION:${text(e.description)}`] : []),
    ...(e.url ? [`URL:${e.url}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

/**
 * Save an event as an .ics file.
 *
 * @param {string} filename
 * @param {Parameters<typeof calendarEvent>[0]} e
 */
export function downloadCalendarEvent(filename, e) {
  const url = URL.createObjectURL(new Blob([calendarEvent(e)], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
