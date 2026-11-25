import { request } from './http'

/**
 * Photos the API serves behind the tenant header, fetched once each however
 * many places show them — a bookings table puts the same few yachts on every
 * row. Each is kept as one object URL while anything shows it and for a short
 * while after, so going back to a page doesn't fetch it again; then the URL is
 * revoked. A failed fetch isn't kept, so the next place to ask tries again.
 *
 * Paths name a file that never changes (a gallery photo is addressed by its
 * own id; a new upload is a new id). A file replaced at the same path — a
 * certificate's scan — is fetched directly, not through here.
 */

/** How long a photo nothing shows any more is kept. */
const GRACE_MS = 30000

/**
 * @typedef {{
 *   refs: number,
 *   url: string | null,
 *   ready: Promise<string | null>,
 *   controller: AbortController,
 *   timer: ReturnType<typeof setTimeout> | null,
 * }} Entry
 */

/** @type {Map<string, Entry>} */
const files = new Map()

/**
 * Start showing a file. `ready` resolves to its object URL, or null if it
 * couldn't be loaded; call `release` when it's no longer shown.
 *
 * @param {string} path e.g. `/v2/yacht-media/${id}/file`
 * @returns {{ ready: Promise<string | null>, release: () => void }}
 */
export function holdApiFile(path) {
  let entry = files.get(path)
  if (!entry) {
    const controller = new AbortController()
    /** @type {Entry} */
    const created = { refs: 0, url: null, controller, timer: null, ready: Promise.resolve(null) }
    created.ready = request('GET', path, { as: 'blob', signal: controller.signal }).then((r) => {
      if (!r.ok || controller.signal.aborted) {
        if (files.get(path) === created) files.delete(path)
        return null
      }
      created.url = URL.createObjectURL(r.data)
      return created.url
    })
    files.set(path, created)
    entry = created
  }
  if (entry.timer) {
    clearTimeout(entry.timer)
    entry.timer = null
  }
  entry.refs += 1

  const held = entry
  let released = false
  return {
    ready: held.ready,
    release: () => {
      if (released) return
      released = true
      held.refs -= 1
      if (held.refs > 0) return
      held.timer = setTimeout(() => {
        if (held.refs > 0) return
        if (files.get(path) === held) files.delete(path)
        held.controller.abort()
        if (held.url) URL.revokeObjectURL(held.url)
      }, GRACE_MS)
    },
  }
}
