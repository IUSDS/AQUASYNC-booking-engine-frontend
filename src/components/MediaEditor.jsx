import { useId, useState } from 'react'
import { Field, Input, Select } from '../ui/Field'
import { Icon } from '../ui/Icon'
import { Notice } from '../ui/Notice'
import { YachtPhoto } from './YachtPhoto'
import { MEDIA_LIBRARY } from '../mocks/media'
import { PHOTO_CATEGORIES } from '../domain/yachts'
import { newId } from '../api/store'
import { canStore } from '../api/source'
import { PHOTO_MAX_MB } from '../api/gallery'
import { cx } from '../lib/cx'

/**
 * @typedef {{
 *   id: string, file: string | null, url: string | null, src?: string | null,
 *   category: string, caption: string, alt: string, hero: boolean,
 *   upload?: File, sortOrder?: number,
 * }} Photo
 *
 * `file` names a library photo, `url` a preview from disk, `src` a photo the
 * booking service holds. A photo still to upload keeps its `upload`.
 */

/**
 * The media manager (PRD §16 "file upload · media gallery · media manager"):
 * drag-and-drop upload, exactly one hero, categories, captions, alt text and
 * order. One component for yachts, experiences and offerings — the SDD's
 * single media table with one owner (§4.4).
 *
 * Order can be changed by dragging a photo or with its arrow buttons, so it
 * works from a keyboard too. Connected, order is all there is to change: the
 * booking service keeps no caption, alt text or hero, and leads with the
 * first photo.
 *
 * With `uploads`, photos from disk are kept to upload when the owner saves —
 * the booking service holds them, in the formats it takes. Without, they're
 * previewed in this browser only, and the note says so rather than letting
 * it look saved. `library` offers the representative stock photos;
 * `categories` asks each photo's category, where something keeps it.
 *
 * @param {{
 *   ownerId: string,
 *   ownerName: string,
 *   photos: Photo[],
 *   onChange: (next: Photo[]) => void,
 *   canEdit: boolean,
 *   emptyText?: string,
 *   uploads?: boolean,
 *   library?: boolean,
 *   categories?: boolean,
 * }} props
 */
export function MediaEditor({ ownerId, ownerName, photos: draft, onChange: setDraft, canEdit, emptyText, uploads = false, library = true, categories = true }) {
  const inputId = useId()
  const [dragging, setDragging] = useState(/** @type {number | null} */ (null))
  const [dropActive, setDropActive] = useState(false)
  const details = canStore('photoDetails')

  /** Keep exactly one hero whenever there is at least one photo — the first, where it can't be chosen. @param {Photo[]} list */
  const commit = (list) => {
    if (!details || (list.length && !list.some((p) => p.hero))) list = list.map((p, i) => ({ ...p, hero: i === 0 }))
    setDraft(list)
  }
  const update = (/** @type {number} */ i, /** @type {Partial<Photo>} */ patch) =>
    commit(draft.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  const setHero = (/** @type {number} */ i) => commit(draft.map((p, j) => ({ ...p, hero: j === i })))
  const move = (/** @type {number} */ from, /** @type {number} */ to) => {
    if (to < 0 || to >= draft.length || from === to) return
    const next = [...draft]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    commit(next)
  }
  const remove = (/** @type {number} */ i) => commit(draft.filter((_, j) => j !== i))

  /** @param {FileList | File[]} files */
  const addFiles = (files) => {
    const images = [...files].filter((f) => f.type.startsWith('image/'))
    if (!images.length) return
    commit([
      ...draft,
      ...images.map((f) => ({
        id: newId(`${ownerId}-m`),
        file: null,
        url: URL.createObjectURL(f),
        src: null,
        ...(uploads ? { upload: f } : {}),
        category: 'Exterior',
        caption: f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
        alt: '',
        hero: false,
      })),
    ])
  }
  const addLibrary = (/** @type {string} */ file) =>
    commit([
      ...draft,
      {
        id: newId(`${ownerId}-m`),
        file,
        url: null,
        category: 'Exterior',
        caption: MEDIA_LIBRARY.find((m) => m.file === file)?.label ?? '',
        alt: '',
        hero: false,
      },
    ])

  const usesSample = draft.some((p) => p.file)
  const hasLocal = draft.some((p) => !p.file && !p.src)

  return (
    <>
      {canEdit && (
        <div className={cx('grid gap-4', library && 'grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] max-[900px]:grid-cols-1')}>
          <label
            htmlFor={inputId}
            onDragOver={(e) => {
              if (dragging !== null) return
              e.preventDefault()
              setDropActive(true)
            }}
            onDragLeave={() => setDropActive(false)}
            onDrop={(e) => {
              if (dragging !== null) return
              e.preventDefault()
              setDropActive(false)
              addFiles(e.dataTransfer.files)
            }}
            className={cx(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors',
              dropActive ? 'border-accent bg-accent-wash/70' : 'border-field-line bg-white/60 hover:border-accent/50 hover:bg-white',
            )}
          >
            <Icon name="upload" size={24} className="text-accent" />
            <span className="text-sm font-medium text-ink">Drop photos here, or browse</span>
            <span className="text-xs text-muted">{uploads ? `JPEG, PNG or WebP, up to ${PHOTO_MAX_MB} MB · landscape works best` : 'JPEG, PNG, WebP or AVIF · landscape works best'}</span>
            <input
              id={inputId}
              type="file"
              accept={uploads ? 'image/jpeg,image/png,image/webp' : 'image/*'}
              multiple
              className="sr-only"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files)
                e.target.value = ''
              }}
            />
          </label>

          {library && (
            <div className="rounded-2xl border border-field-line bg-white/60 p-4">
              <p className="text-xs font-medium text-ink-soft">Or add from the sample library</p>
              <ul className="mt-3 grid grid-cols-3 gap-2">
                {MEDIA_LIBRARY.map((m) => {
                  const added = draft.some((p) => p.file === m.file)
                  return (
                    <li key={m.file}>
                      <button
                        type="button"
                        onClick={() => addLibrary(m.file)}
                        disabled={added}
                        className="group relative block aspect-[3/2] w-full overflow-hidden rounded-lg ring-accent/40 transition hover:ring-2 disabled:cursor-default disabled:opacity-45 disabled:ring-0"
                      >
                        <YachtPhoto photo={{ file: m.file, url: null, alt: '' }} sizes="120px" alt="" />
                        <span className="sr-only">{added ? `${m.label} — already added` : `Add ${m.label}`}</span>
                        {added && (
                          <span className="absolute inset-0 grid place-items-center bg-white/40 text-accent" aria-hidden="true">
                            <Icon name="check" size={18} />
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {(usesSample || hasLocal) && (
        <Notice>
          {usesSample && `Library photos are representative stock images, not photographs of ${ownerName}. `}
          {hasLocal &&
            (uploads
              ? 'New photos upload when you save.'
              : 'Photos from your computer are previewed in this browser only until the media service is connected.')}
        </Notice>
      )}

      {draft.length === 0 ? (
        <p className="rounded-2xl bg-white/60 px-5 py-8 text-center text-sm text-muted">
          {(details ? emptyText : null) ?? (details ? 'No photos yet. The first one you add becomes the hero — the image on the cards and the booking site.' : 'No photos yet. The first one leads — it’s the cover on the booking site.')}
        </p>
      ) : (
        <ol className="grid grid-cols-3 gap-4 max-[1250px]:grid-cols-2 max-[700px]:grid-cols-1" aria-label="Photos in display order">
          {draft.map((p, i) => (
            <li
              key={p.id}
              draggable={canEdit}
              onDragStart={(e) => {
                setDragging(i)
                e.dataTransfer.effectAllowed = 'move'
              }}
              onDragOver={(e) => dragging !== null && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                if (dragging !== null) move(dragging, i)
                setDragging(null)
              }}
              onDragEnd={() => setDragging(null)}
              className={cx(
                'flex flex-col overflow-hidden rounded-2xl border bg-white/85 transition',
                p.hero ? 'border-accent/50 ring-2 ring-accent/15' : 'border-field-line',
                dragging === i && 'opacity-50',
              )}
            >
              <div className="relative aspect-[3/2] overflow-hidden bg-[#dfe8f4]">
                <YachtPhoto photo={p} sizes="(max-width: 700px) 100vw, 360px" alt={p.alt || `Photo ${i + 1}`} />
                <span className="absolute top-2.5 left-2.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium tabular-nums text-ink-soft">
                  {i + 1}
                  {p.hero && (details ? ' · Hero' : ' · Cover')}
                </span>
                {canEdit && (
                  <div className="absolute top-2 right-2 flex gap-1">
                    <IconButton label={`Move photo ${i + 1} earlier`} onClick={() => move(i, i - 1)} disabled={i === 0}>‹</IconButton>
                    <IconButton label={`Move photo ${i + 1} later`} onClick={() => move(i, i + 1)} disabled={i === draft.length - 1}>›</IconButton>
                    <IconButton label={`Remove photo ${i + 1}`} onClick={() => remove(i)}>
                      <Icon name="close" size={13} />
                    </IconButton>
                  </div>
                )}
              </div>

              {details && (
                <div className="grid gap-3 p-4">
                  <label className="flex items-center gap-2 text-[13px] font-medium text-ink-soft">
                    <input
                      type="radio"
                      name={`${ownerId}-hero`}
                      checked={p.hero}
                      onChange={() => setHero(i)}
                      className="size-4 accent-accent"
                    />
                    Hero photo
                  </label>
                  <div className="grid gap-3">
                    {categories && (
                      <Field label="Category">
                        <Select value={p.category} onChange={(e) => update(i, { category: e.target.value })}>
                          {PHOTO_CATEGORIES.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </Select>
                      </Field>
                    )}
                    <Field label="Caption">
                      <Input value={p.caption} onChange={(e) => update(i, { caption: e.target.value })} />
                    </Field>
                  </div>
                  <Field label="Alt text" required hint={p.alt.trim() ? undefined : 'What a screen reader says instead of the photo.'}>
                    <Input value={p.alt} onChange={(e) => update(i, { alt: e.target.value })} placeholder="e.g. Catamaran at anchor off Lido Key" />
                  </Field>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

/** @param {{ label: string, onClick: () => void, disabled?: boolean, children: import('react').ReactNode }} props */
function IconButton({ label, onClick, disabled, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid size-7 place-items-center rounded-full bg-white/90 text-sm text-ink-soft shadow-sm transition hover:bg-white hover:text-accent disabled:opacity-40"
    >
      {children}
    </button>
  )
}
