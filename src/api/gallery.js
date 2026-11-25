import { del, get, patch, post } from './http'

/**
 * Photo galleries the booking service holds — a yacht's, a tour type's.
 *
 * Both have the same shape on the API: the owner lists its photos as
 * `{ media: [...] }` and takes an upload as multipart at the same path; each
 * photo is changed or deleted by its own id, and its file is served (behind
 * the tenant header) from `<fileBase>/<id>/file`.
 *
 * @typedef {import('../components/MediaEditor').Photo} Photo
 * @typedef {import('./audit').Result & { discard?: boolean, warning?: string }} SaveResult
 */

/** What the API stores as a photo. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const PHOTO_MAX_MB = 10

/** @param {File} file @param {string[]} types @param {number} maxMb @param {string} what */
export function fileProblem(file, types, maxMb, what) {
  if (!types.includes(file.type)) return `${file.name} isn’t a ${what}.`
  if (file.size > maxMb * 1024 * 1024) return `${file.name} is over ${maxMb} MB.`
  return null
}

/** Multipart form fields, leaving out the ones not set. @param {Record<string, string | Blob | boolean | null | undefined>} fields */
export function form(fields) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) {
    if (value === null || value === undefined || value === '') continue
    data.append(key, typeof value === 'boolean' ? String(value) : value)
  }
  return data
}

/** @param {any} m @param {string} fileBase @returns {Photo} */
export const photoFromApi = (m, fileBase) => ({
  id: m.id,
  file: null,
  url: null,
  src: `${fileBase}/${m.id}/file`,
  category: '',
  caption: m.caption ?? '',
  alt: m.alt_text ?? '',
  hero: Boolean(m.is_hero),
  sortOrder: m.sort_order ?? 0,
})

/** The gallery in its order — the API lists the hero first. @param {any[]} media @param {string} fileBase */
export const galleryFromApi = (media, fileBase) => [...media].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((m) => photoFromApi(m, fileBase))

/**
 * Why a gallery can't be saved, or null: exactly one hero, every photo
 * described, and nothing longer than the API keeps.
 *
 * @param {Photo[]} media
 */
export function galleryProblem(media) {
  if (media.length && media.filter((m) => m.hero).length !== 1) return 'Mark exactly one photo as the hero.'
  const undescribed = media.findIndex((m) => !m.alt.trim())
  if (undescribed >= 0) return `Photo ${undescribed + 1} needs alt text — it is what a screen reader says instead.`
  if (media.some((m) => m.alt.trim().length > 255 || m.caption.trim().length > 255)) return 'Keep captions and alt text under 255 characters.'
  for (const m of media) {
    const problem = m.upload ? fileProblem(m.upload, PHOTO_TYPES, PHOTO_MAX_MB, 'JPEG, PNG or WebP photo') : null
    if (problem) return problem
  }
  return null
}

/**
 * Save a gallery: removed photos deleted, new ones uploaded, the hero set,
 * then captions, alt text and order — and the gallery read back and kept,
 * whatever happened, so the form starts again from what the API holds.
 *
 * @param {{
 *   before: Photo[],
 *   media: Photo[],
 *   list: string,
 *   item: string,
 *   fileBase: string,
 *   keep: (gallery: Photo[]) => void,
 * }} g `list` is the owner's media path, `item` the path photos are changed under.
 * @returns {Promise<SaveResult>}
 */
export async function saveGallery({ before, media, list, item, fileBase, keep }) {
  let wrote = false
  /** Read the gallery back and keep it; the error, if any, says the earlier steps stood. @param {string | null} error */
  const finish = async (error) => {
    const read = await get(list)
    if (read.ok && Array.isArray(read.data?.media)) keep(galleryFromApi(read.data.media, fileBase))
    if (!error) return /** @type {SaveResult} */ ({ ok: true })
    return /** @type {SaveResult} */ ({ ok: false, error: wrote ? `${error} The changes before it were saved — the tab shows the gallery as it now is.` : error, discard: wrote })
  }

  // Removed photos go first, so the hero the API promotes on a delete is overwritten below.
  for (const photo of before.filter((p) => !media.some((m) => m.id === p.id))) {
    const removed = await del(`${item}/${photo.id}`)
    if (!removed.ok) return finish(removed.error)
    wrote = true
  }
  /** The API's row for each photo in the draft. @type {Map<string, any>} */
  const saved = new Map(before.map((p) => [p.id, { id: p.id, caption: p.caption, alt_text: p.alt, sort_order: p.sortOrder, is_hero: p.hero }]))
  for (const m of media.filter((x) => x.upload)) {
    const uploaded = await post(list, form({ file: m.upload, caption: m.caption.trim(), alt_text: m.alt.trim(), is_hero: m.hero }))
    if (!uploaded.ok) return finish(uploaded.error)
    wrote = true
    saved.set(m.id, uploaded.data)
  }
  // The API keeps a hero whenever there are photos, so the new one is made the hero before anything else changes.
  const hero = media.find((m) => m.hero)
  const heroRow = hero && saved.get(hero.id)
  if (heroRow && !heroRow.is_hero) {
    const made = await patch(`${item}/${heroRow.id}`, { is_hero: true })
    if (!made.ok) return finish(made.error)
    wrote = true
  }
  for (const [index, m] of media.entries()) {
    const row = saved.get(m.id)
    if (!row) continue
    /** @type {Record<string, unknown>} */
    const changes = {}
    if ((row.caption ?? '') !== m.caption.trim()) changes.caption = m.caption.trim()
    if ((row.alt_text ?? '') !== m.alt.trim()) changes.alt_text = m.alt.trim()
    if (row.sort_order !== index) changes.sort_order = index
    if (!Object.keys(changes).length) continue
    const updated = await patch(`${item}/${row.id}`, changes)
    if (!updated.ok) return finish(updated.error)
    wrote = true
  }
  return finish(null)
}
