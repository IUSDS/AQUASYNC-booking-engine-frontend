import { MediaEditor } from '../../../../../components/MediaEditor'
import { CONNECTED, canStore } from '../../../../../api/source'

/**
 * Media (Screen 4) — the shared media manager, owned by this yacht.
 *
 * Connected, the photos are the booking service's: new ones upload when the
 * tab is saved, the stock library isn't offered (they'd be another boat's
 * pictures on this one), and there's no category, which the API doesn't keep.
 *
 * @param {import('./types').TabProps<import('../../../../../components/MediaEditor').Photo[]>} props
 */
export function MediaTab({ yacht, draft, setDraft, canEdit }) {
  return (
    <MediaEditor
      ownerId={yacht.id}
      ownerName={yacht.name}
      photos={draft}
      onChange={setDraft}
      canEdit={canEdit}
      uploads={CONNECTED}
      library={!CONNECTED}
      categories={canStore('photoCategories')}
      emptyText="No photos yet. The first one you add becomes the hero — the image on the fleet card and the booking site."
    />
  )
}
