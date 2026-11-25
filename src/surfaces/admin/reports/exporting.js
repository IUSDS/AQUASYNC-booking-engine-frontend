import { CONNECTED } from '../../../api/source'
import { useToast } from '../../../hooks/useToast'
import { downloadCsv } from '../../../lib/csv'

/** Hand the browser a file to save. @param {Blob} blob @param {string} name */
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * A report's CSV. Connected, it is the booking service's own export of the
 * report (`format=csv`): every row rather than the page on screen, money in
 * decimal units, a closing Total row — read with the tenant header, so it
 * is fetched and handed over as a file rather than linked. On the sample
 * workspace the screen writes it from what it shows.
 *
 * @returns {(read: { csv?: (q: Record<string, unknown>) => Promise<import('../../../api/http').HttpResult> } | null, query: Record<string, unknown>, name: string, rows: () => (string | number)[][]) => void}
 */
export function useExport() {
  const toast = useToast()
  return (read, query, name, rows) => {
    if (CONNECTED && read?.csv) {
      toast('Preparing the export — every row, from the booking service.')
      read.csv(query).then((r) => {
        if (r.ok && r.data instanceof Blob) saveBlob(r.data, name)
        else toast(`The export didn’t download. ${r.ok ? 'The booking service sent no file.' : r.error}`)
      })
      return
    }
    downloadCsv(name, rows())
  }
}
