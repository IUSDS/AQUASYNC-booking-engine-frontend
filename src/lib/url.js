/**
 * The query string as it is now — not as of the last render.
 *
 * React Router hands a `setSearchParams` updater the params of the render that
 * created it, so two changes in one tick (a search box cleared, then a select
 * changed, before React re-renders) would each start from the same old URL
 * and the second would undo the first. The history entry itself is updated at
 * once, so reading it here means every change lands.
 */
export function liveParams() {
  return new URLSearchParams(window.location.search)
}
