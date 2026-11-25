import { useEffect, useState } from 'react'
import { holdApiFile } from '../api/files'

/**
 * An object URL for a photo the API serves only with the tenant header —
 * yacht and tour type photos — which a bare `<img src>` can't send. Null
 * while it loads, if it can't be loaded, or with no path.
 *
 * Every component showing the same path shares one fetch and one URL
 * (`api/files.js`), so a table with a thumbnail on each row costs one request
 * per yacht, not one per row.
 *
 * @param {string | null | undefined} path e.g. `/v2/yacht-media/${id}/file`
 */
export function useApiFile(path) {
  const [file, setFile] = useState(/** @type {{ path: string, url: string } | null} */ (null))

  useEffect(() => {
    if (!path) return
    const held = holdApiFile(path)
    let showing = true
    held.ready.then((url) => {
      if (showing && url) setFile({ path, url })
    })
    return () => {
      showing = false
      held.release()
    }
  }, [path])

  // A URL for a path this component no longer shows isn't returned.
  return file?.path === path ? file.url : null
}
