import { Icon } from '../../../ui/Icon'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { CONNECTED, LIVE_MODULES, retryFailed } from '../../../api/source'
import { listJoin } from '../../../lib/text'

/**
 * Connected to the API, the console's live modules load when it opens. If
 * any fail — the service is down, or its database is — this says which, on
 * every page, in the service's words, with a way to try those again. Nothing
 * is shown while they work.
 */
export function ConnectionBanner() {
  const { sync } = useWorkspace()
  const failed = Object.entries(LIVE_MODULES).filter(([key]) => sync[key]?.status === 'error')
  if (!CONNECTED || !failed.length) return null
  const names = listJoin(failed.map(([, label], i) => (i === 0 ? label : label.toLowerCase())))

  return (
    <div role="alert" className="mx-[30px] mb-1 flex flex-wrap items-center gap-3 rounded-[18px] bg-status-critical-fg px-5 py-3 text-[13px] text-white max-[1250px]:mx-6 max-[600px]:mx-4 print:hidden">
      <Icon name="warning" size={18} />
      <p className="min-w-0 flex-1">
        <strong className="font-semibold">{names} didn’t load from the booking service.</strong> {sync[failed[0][0]]?.error}
      </p>
      <button type="button" onClick={() => retryFailed()} className="rounded-pill bg-white px-4 py-1.5 text-xs font-semibold text-status-critical-fg hover:bg-[#fde9e8]">
        Try again
      </button>
    </div>
  )
}
