import { useEffect, useEffectEvent, useState } from 'react'
import { CONNECTED } from '../../../api/source'
import { httpWidgetApi } from '../../../api/widgetPublic'
import { sampleWidgetApi } from './sampleApi'

/**
 * The widget API a journey talks to: the Booking Engine's public widget API
 * when the console is connected, the sample workspace's answers when it
 * isn't — the same calls and shapes either way.
 *
 * @param {string} key The widget's public key.
 * @param {{ drafts?: boolean }} [options] `drafts`: the console previewing a widget that isn't live (sample workspace only — the API shows nothing until it's published).
 * @returns {import('../../../api/widgetPublic').WidgetApi}
 */
export const widgetApi = (key, options) => (CONNECTED ? httpWidgetApi(key) : sampleWidgetApi(key, options))

/**
 * One read from the widget API, kept while `key` stays the same — what a
 * step shows. `null` key loads nothing. `onLoaded` runs with the answer, for
 * a step that moves on by itself (one region, one category).
 *
 * @param {string | null} key Changes when what to load changes.
 * @param {() => Promise<import('../../../api/http').HttpResult>} load
 * @param {(result: import('../../../api/http').HttpResult) => void} [onLoaded]
 */
export function useRemote(key, load, onLoaded) {
  const [held, setHeld] = useState(/** @type {{ key: string, result: import('../../../api/http').HttpResult } | null} */ (null))
  const [round, setRound] = useState(0)
  const read = useEffectEvent(load)
  const loaded = useEffectEvent((/** @type {import('../../../api/http').HttpResult} */ r) => onLoaded?.(r))
  const current = key === null ? null : `${key}#${round}`

  useEffect(() => {
    if (current === null) return
    let live = true
    read().then((result) => {
      if (!live) return
      setHeld({ key: current, result })
      loaded(result)
    })
    return () => {
      live = false
    }
  }, [current])

  const result = held && held.key === current ? held.result : null
  return {
    loading: current !== null && !result,
    data: result?.ok ? result.data : null,
    error: result && !result.ok ? result : null,
    reload: () => setRound((n) => n + 1),
  }
}
