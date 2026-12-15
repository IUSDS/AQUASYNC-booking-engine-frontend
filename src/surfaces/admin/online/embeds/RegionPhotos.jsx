import { useEffect, useState } from 'react'
import { Panel } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Modal } from '../../../../ui/Modal'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { MediaEditor } from '../../../../components/MediaEditor'
import { YachtPhoto } from '../../../../components/YachtPhoto'
import { useToast } from '../../../../hooks/useToast'
import { CONNECTED, canStore } from '../../../../api/source'
import { loadRegionPhotos, regionPhotos, saveRegionPhotos } from '../../../../api/widgets'

/**
 * The picture each region shows on a widget's first step — "where would you
 * like to sail?" A region's cover is its hero photo; one without any shows a
 * plain card. Connected, the photos are the booking service's
 * (`/v2/admin/regions/{id}/media`), read when this tab opens.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState, canEdit: boolean }} props
 */
export function RegionPhotos({ state, canEdit }) {
  const toast = useToast()
  const regions = state.regions.filter((r) => r.status === 'active')
  const ids = regions.map((r) => r.id).join(',')
  const [loaded, setLoaded] = useState(/** @type {Record<string, string>} */ ({}))
  const [editing, setEditing] = useState(/** @type {string | null} */ (null))
  const [draft, setDraft] = useState(/** @type {import('../../../../components/MediaEditor').Photo[]} */ ([]))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!CONNECTED || !ids) return
    let live = true
    for (const id of ids.split(',')) {
      loadRegionPhotos(id).then((r) => {
        if (live) setLoaded((l) => ({ ...l, [id]: r.ok ? 'ready' : r.error }))
      })
    }
    return () => {
      live = false
    }
  }, [ids])

  const region = regions.find((r) => r.id === editing)

  const save = async () => {
    if (!editing) return
    setBusy(true)
    const r = await saveRegionPhotos(editing, draft)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setEditing(null)
    toast(`${region?.name ?? 'Region'} photos saved`)
  }

  if (!regions.length) {
    return (
      <Panel>
        <EmptyState icon="image" title="No regions yet">
          Regions are set up in Fleet setup. Each one gets a cover photo here for a widget’s first step.
        </EmptyState>
      </Panel>
    )
  }

  return (
    <>
      <p className="mb-4 max-w-3xl text-[13px] text-muted">
        A widget starts with “Where would you like to sail?” — one card per region with something to book. A widget for a single region skips the step. The cover is the region’s hero photo.
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-5">
        {regions.map((r) => {
          const photos = regionPhotos(state, r.id)
          const hero = photos.find((p) => p.hero) ?? photos[0] ?? null
          const status = CONNECTED ? loaded[r.id] : 'ready'
          return (
            <article key={r.id} className="flex flex-col overflow-hidden rounded-card bg-white/81">
              <div className="m-3 mb-0 aspect-[2/1] overflow-hidden rounded-[18px] bg-[#dfe8f4]">
                {status === 'ready' || hero ? <YachtPhoto photo={hero} sizes="(max-width: 700px) 92vw, 420px" alt={hero?.alt ?? ''} /> : <span className="block size-full animate-pulse bg-[#e3eaf3]" />}
              </div>
              <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
                <h3 className="font-display text-[17px] font-[550] tracking-[-0.3px]">{r.name}</h3>
                <p className="mt-1 text-[13px] text-muted">
                  {status && status !== 'ready' ? status : photos.length ? `${photos.length} photo${photos.length === 1 ? '' : 's'} · ${hero?.caption || 'cover set'}` : 'No photo yet — the card shows plain'}
                </p>
                {canEdit && (
                  <Button
                    size="small"
                    className="mt-4 self-start"
                    disabled={CONNECTED && status !== 'ready'}
                    onClick={() => {
                      setDraft(photos.map((p) => ({ ...p })))
                      setError(null)
                      setEditing(r.id)
                    }}
                  >
                    <Icon name="image" size={14} />
                    {photos.length ? 'Edit photos' : 'Add a photo'}
                  </Button>
                )}
              </div>
            </article>
          )
        })}
      </div>

      {region && (
        <Modal
          open
          onClose={() => setEditing(null)}
          size="xwide"
          title={`${region.name} photos`}
          description={canStore('photoDetails') ? 'The hero is the cover a widget shows for this region.' : 'The first photo is the cover a widget shows for this region.'}
          footer={
            <>
              <Button onClick={() => setEditing(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={save}>
                {busy ? 'Saving…' : 'Save photos'}
              </Button>
            </>
          }
        >
          {error && (
            <Notice tone="critical" className="mb-4">
              {error}
            </Notice>
          )}
          <MediaEditor ownerId={region.id} ownerName={region.name} photos={draft} onChange={setDraft} canEdit={canEdit} uploads={CONNECTED} library={!CONNECTED} categories={false} emptyText="No photos yet. Add one — it becomes the region’s cover." />
        </Modal>
      )}
    </>
  )
}
