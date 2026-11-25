/**
 * The sample photo library.
 *
 * Representative stock photography (Unsplash and Pexels licences; see
 * projectDetails/…/images/provenance.json) — none of it shows the sample
 * vessels, and the media tab says so. Each file ships as AVIF and WebP at 400
 * and 800 px wide, 3:2, under `public/media/`.
 *
 * Until the media service exists, a yacht's photo references one of these by
 * `file`, or holds a browser-local `url` for a photo previewed from disk.
 */
export const MEDIA_LIBRARY = [
  { file: 'catamaran', label: 'Sailing catamaran at anchor', credit: 'Jordan Irving · Unsplash' },
  { file: 'motor-yacht', label: 'Motor yacht off a green shoreline', credit: 'Unsplash' },
  { file: 'sunset-sailing', label: 'Sailing at sunset', credit: 'Mads Schmidt Rasmussen · Unsplash' },
  { file: 'yacht-interior', label: 'Salon and galley', credit: 'Mark Stebnicki · Pexels' },
  { file: 'yacht-dining', label: 'Lunch on deck', credit: 'KoolShooters · Pexels' },
  { file: 'dolphins', label: 'Dolphins alongside', credit: 'Jimmy Conover · Unsplash' },
  { file: 'catamaran-calm', label: 'Catamaran on calm water', credit: 'Deborah Varrie · Unsplash' },
  { file: 'motor-yacht-aerial', label: 'Motor yacht from above', credit: 'Hameen Reynolds · Unsplash' },
  { file: 'motor-yacht-turquoise', label: 'Motor yacht on clear water', credit: 'Mauro Lima · Unsplash' },
]

/**
 * Photographs of the places boats are kept, for the dashboard's locations.
 * They show the city, not the operator's own berth. A marina points at one by
 * `photo`; one without a photo of its own shows `COASTAL_PHOTO`.
 */
export const LOCATION_PHOTOS = [
  { file: 'marina-sarasota', label: 'Boats and palms at a Sarasota marina', credit: 'Jeffrey Eisen · Unsplash' },
  { file: 'st-petersburg', label: 'The St. Petersburg waterfront at sunset', credit: 'AK · Unsplash' },
]

/** What a location without a photo of its own shows: open water, labelled as representative. */
export const COASTAL_PHOTO = { file: 'motor-yacht-aerial', label: 'Representative coastal photography', credit: 'Hameen Reynolds · Unsplash' }
