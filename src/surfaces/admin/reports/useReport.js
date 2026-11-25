import { useEffect, useState, useSyncExternalStore } from 'react'
import { CONNECTED } from '../../../api/source'
import { getState, subscribe } from '../../../api/store'

const never = () => () => {}
const nothing = () => null

/**
 * One report, read when the screen asks for it — keyed on its query, so a
 * change of dates or grouping reads it again and a reply to a query the
 * reader has since moved on from is dropped (the request is aborted).
 *
 * While a new answer is on its way the last one stays on screen, marked
 * `stale`, so a chart doesn't blank and jump on every filter change. On the
 * sample workspace the answer is worked out from the records, and worked
 * out again whenever they change.
 *
 * `failure` is the whole refusal behind `error` — its status, code and
 * problem — for the one a screen answers rather than shows: two currencies
 * in the window, which asks the reader to choose one.
 *
 * @template T
 * @param {(query: any, options: { signal: AbortSignal }) => Promise<import('../../../api/http').HttpResult>} read
 * @param {Record<string, unknown> | string | null} query null skips the read
 * @returns {{ data: T | null, loading: boolean, stale: boolean, error: string | null, failure: import('../../../api/http').HttpFailure | null, retry: () => void }}
 */
export function useReport(read, query) {
  const key = JSON.stringify(query)
  const records = useSyncExternalStore(CONNECTED ? never : subscribe, CONNECTED ? nothing : getState)
  const [attempt, setAttempt] = useState(0)
  const [got, setGot] = useState(
    /** @type {{ read: typeof read | null, key: string, attempt: number, records: unknown, result: import('../../../api/http').HttpResult | null }} */ ({ read: null, key: '', attempt: -1, records: null, result: null }),
  )

  useEffect(() => {
    if (key === 'null') return
    const ask = new AbortController()
    read(JSON.parse(key), { signal: ask.signal }).then((result) => {
      if (ask.signal.aborted || (!result.ok && result.code === 'ABORTED')) return
      setGot({ read, key, attempt, records, result })
    })
    return () => ask.abort()
  }, [read, key, attempt, records])

  const current = got.read === read && got.key === key && got.attempt === attempt && got.records === records
  const sameReport = got.read === read
  const last = sameReport ? got.result : null
  return {
    data: /** @type {T | null} */ (last?.ok ? last.data : null),
    loading: key !== 'null' && !current,
    stale: !current && Boolean(last?.ok),
    error: current && last && !last.ok ? last.error : null,
    failure: current && last && !last.ok ? last : null,
    retry: () => setAttempt((n) => n + 1),
  }
}
