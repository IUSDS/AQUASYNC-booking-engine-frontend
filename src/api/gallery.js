import { del, get, patch, post } from './http'
import { canStore, uploadLimit } from './source'

/**
 * Photo galleries the booking service holds — a yacht's, a tour type's.
 *
 * Both have the same shape on the API: the owner lists its photos as
 * `{ media: [...] }` and takes an upload as multipart at the same path; each
 * photo is moved or deleted by its own id, and its file is served (behind
 * the tenant header) from `<fileBase>/<id>/file`. Since December 2026 the
 * API keeps no caption, alt text or hero: the first photo is the cover.
 *
 * @typedef {import('../components/MediaEditor').Photo} Photo
 * @typedef {import('./audit').Result & { discard?: boolean, warning?: string }} SaveResult
 */

/** What the API stores as a photo. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const PHOTO_MAX_MB = uploadLimit(10)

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
  caption: '',
  alt: '',
  hero: false,
  sortOrder: m.sort_order ?? 0,
})

/** The gallery in its order; its first photo is the cover. @param {any[]} media @param {string} fileBase */
export const galleryFromApi = (media, fileBase) =>
  [...media].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((m, i) => ({ ...photoFromApi(m, fileBase), hero: i === 0 }))

/**
 * Why a gallery can't be saved, or null: exactly one hero, every photo
 * described (where something keeps those), and no file the API won't take.
 *
 * @param {Photo[]} media
 */
export function galleryProblem(media) {
  if (canStore('photoDetails')) {
    if (media.length && media.filter((m) => m.hero).length !== 1) return 'Mark exactly one photo as the hero.'
    const undescribed = media.findIndex((m) => !m.alt.trim())
    if (undescribed >= 0) return `Photo ${undescribed + 1} needs alt text — it is what a screen reader says instead.`
    if (media.some((m) => m.alt.trim().length > 255 || m.caption.trim().length > 255)) return 'Keep captions and alt text under 255 characters.'
  }
  for (const m of media) {
    const problem = m.upload ? fileProblem(m.upload, PHOTO_TYPES, PHOTO_MAX_MB, 'JPEG, PNG or WebP photo') : null
    if (problem) return problem
  }
  return null
}

/**
 * Save a gallery: removed photos deleted, new ones uploaded, then each put in
 * its place — and the gallery read back and kept, whatever happened, so the
 * form starts again from what the API holds.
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

  for (const photo of before.filter((p) => !media.some((m) => m.id === p.id))) {
    const removed = await del(`${item}/${photo.id}`)
    if (!removed.ok) return finish(removed.error)
    wrote = true
  }
  /** The API's row for each photo in the draft. @type {Map<string, any>} */
  const saved = new Map(before.map((p) => [p.id, { id: p.id, sort_order: p.sortOrder }]))
  for (const m of media.filter((x) => x.upload)) {
    const uploaded = await post(list, form({ file: m.upload }))
    if (!uploaded.ok) return finish(uploaded.error)
    wrote = true
    saved.set(m.id, uploaded.data)
  }
  for (const [index, m] of media.entries()) {
    const row = saved.get(m.id)
    if (!row || row.sort_order === index) continue
    const updated = await patch(`${item}/${row.id}`, { sort_order: index })
    if (!updated.ok) return finish(updated.error)
    wrote = true
  }
  return finish(null)
}
