import { get } from './http'

/** How far ahead the dashboard looks, in days. */
export const CERTIFICATE_DAYS = 60
export const SERVICE_DAYS = 30

/**
 * Yacht certificates lapsing and services falling due, from the Booking Engine
 * API, soonest first. One that has already passed is on it too.
 *
 * @param {unknown} _query
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function readUpkeep(_query, { signal } = {}) {
  const [docs, services] = await Promise.all([
    get('/v2/admin/yacht-documents/expiring', { query: { within_days: CERTIFICATE_DAYS }, signal }),
    get('/v2/admin/maintenance-logs/service-due', { query: { within_days: SERVICE_DAYS }, signal }),
  ])
  if (!docs.ok) return docs
  if (!services.ok) return services
  const words = (/** @type {string} */ kind) => {
    const text = kind.replace(/_/g, ' ').trim()
    return text.charAt(0).toUpperCase() + text.slice(1)
  }
  const rows = [
    ...(docs.data?.documents ?? []).map((/** @type {any} */ d) => ({ id: d.id, yachtId: d.yacht_id, kind: 'certificate', what: words(d.kind ?? 'Certificate'), on: String(d.expires_on ?? '').slice(0, 10) })),
    ...(services.data?.maintenance_logs ?? []).map((/** @type {any} */ m) => ({ id: m.id, yachtId: m.yacht_id, kind: 'service', what: m.work_performed ? `Service after “${m.work_performed}”` : 'Service', on: String(m.next_service_due_on ?? '').slice(0, 10) })),
  ]
  return { ...docs, data: /** @type {{ id: string, yachtId: string, kind: 'certificate' | 'service', what: string, on: string }[]} */ (rows.filter((x) => x.on).sort((a, b) => a.on.localeCompare(b.on))) }
}
