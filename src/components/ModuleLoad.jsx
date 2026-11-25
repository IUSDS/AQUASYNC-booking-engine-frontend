import { Panel } from '../ui/Panel'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Skeleton } from '../ui/Skeleton'
import { retryFailed } from '../api/source'

/**
 * Stands in for a live module's records while the console loads them from
 * the booking service — or says it couldn't, in the service's words, with a
 * way to try again. Never an empty list that looks like "you have none".
 *
 * @param {{ state: 'loading' | 'error', error?: string | null, label: string }} props
 */
export function ModuleLoad({ state, error, label }) {
  if (state === 'error') {
    return (
      <Panel>
        <EmptyState icon="warning" title={`${label} didn’t load`} action={<Button onClick={() => retryFailed()}>Try again</Button>}>
          {error}
        </EmptyState>
      </Panel>
    )
  }
  return (
    <Panel>
      <div aria-busy="true" aria-label={`Loading ${label.toLowerCase()}`} className="grid gap-4 px-6 py-6">
        {['58%', '44%', '66%'].map((w) => (
          <Skeleton key={w} className="h-4" width={w} />
        ))}
      </div>
    </Panel>
  )
}
