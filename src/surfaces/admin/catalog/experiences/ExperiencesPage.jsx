import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Tabs } from '../../../../ui/Tabs'
import { StatStrip } from '../../../../ui/StatStrip'
import { Panel } from '../../../../ui/Panel'
import { EmptyState } from '../../../../ui/EmptyState'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { lookup } from '../../../../domain/bookings'
import { experienceCard } from '../../../../domain/catalog'
import { catalogPermissions } from '../permissions'
import { CatalogTabs } from '../CatalogTabs'
import { ExperienceCard } from './ExperienceCard'
import { CreateExperienceDialog } from './CreateExperienceDialog'
import { canStore, loadState } from '../../../../api/source'
import { ModuleLoad } from '../../../../components/ModuleLoad'

const VIEWS = [
  { key: 'all', label: 'All', test: (/** @type {{ status: string }} */ x) => x.status !== 'retired' },
  { key: 'published', label: 'Published', test: (/** @type {{ status: string }} */ x) => x.status === 'published' },
  { key: 'draft', label: 'Drafts', test: (/** @type {{ status: string }} */ x) => x.status === 'draft' },
  // Connected, a tour type can't be paused, so there's no such view.
  ...(canStore('pausedTourTypes') ? [{ key: 'paused', label: 'Paused', test: (/** @type {{ status: string }} */ x) => x.status === 'paused' }] : []),
  { key: 'retired', label: 'Retired', test: (/** @type {{ status: string }} */ x) => x.status === 'retired' },
]

/**
 * Experiences — the tour type list (PRD §11.3 Screen 6).
 *
 * Define the experience once, offer it across the eligible fleet. Each card
 * says where it actually sells, because a published experience on no yacht
 * still sells nothing. New experiences start from one of the nine charter
 * families.
 */
export function ExperiencesPage() {
  const state = useWorkspace()
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const perms = catalogPermissions(state.session.role)

  const cards = useMemo(() => state.experiences.map((x) => experienceCard(state, x)), [state])
  const view = VIEWS.find((v) => v.key === params.get('view')) ?? VIEWS[0]
  const shown = cards.filter((c) => view.test(c.experience))
  const working = state.experiences.filter((x) => x.status !== 'retired')
  const selling = lookup(state).offeringList.filter((o) => o.selling)
  const load = loadState(state, 'tourTypes')

  return (
    <>
      <PageHeader
        eyebrow="Fleet & team"
        title="Experiences"
        sub="Define the experience once, offer it across your eligible fleet. Each one decides how a trip is priced, how it runs, what guests are asked and when it can be sold."
        actions={
          <>
            <Button as={Link} to="/offerings">
              <Icon name="grid" size={16} />
              Offering matrix
            </Button>
            {perms.create && load === 'ready' && (
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Icon name="plus" size={16} />
                Create experience
              </Button>
            )}
          </>
        }
      />

      <CatalogTabs
        experiences={working.length}
        addons={state.addons.filter((a) => a.status !== 'archived').length}
        offerings={state.offerings.filter((o) => o.status !== 'retired').length}
        className="mb-6"
      />

      {load !== 'ready' ? (
        <ModuleLoad state={load} error={state.sync.tourTypes?.error} label="Tour types" />
      ) : (
        <>
          <StatStrip
            items={[
              { label: 'Experiences', value: working.length, hint: `${working.filter((x) => x.status === 'published').length} published` },
              {
                label: 'Private · shared',
                value: `${working.filter((x) => x.mode === 'exclusive').length} · ${working.filter((x) => x.mode === 'shared').length}`,
                hint: 'Whole vessel or per seat',
              },
              { label: 'On sale now', value: selling.length, hint: `Offerings across ${new Set(selling.map((o) => o.yachtId)).size} yachts` },
              { label: 'Drafts', value: working.filter((x) => x.status === 'draft').length, hint: 'Not yet published' },
            ]}
          />

          <Tabs
            label="Show"
            className="mb-6"
            value={view.key}
            onChange={(key) => setParams(key === 'all' ? {} : { view: key }, { replace: true })}
            items={VIEWS.map((v) => ({ key: v.key, label: v.label, count: cards.filter((c) => v.test(c.experience)).length }))}
          />

          {shown.length ? (
            <div className="grid grid-cols-3 gap-4 max-[1250px]:grid-cols-2 max-[700px]:grid-cols-1">
              {shown.map((card) => (
                <ExperienceCard key={card.experience.id} card={card} />
              ))}
            </div>
          ) : (
            <Panel>
              <EmptyState
                icon="ship"
                title={view.key === 'all' ? 'No experiences yet' : `No ${view.label.toLowerCase()} experiences`}
                action={
                  view.key === 'all' && perms.create ? (
                    <Button onClick={() => setCreating(true)}>Create experience</Button>
                  ) : view.key !== 'all' ? (
                    <Button onClick={() => setParams({}, { replace: true })}>Show all</Button>
                  ) : undefined
                }
              >
                {view.key === 'all'
                  ? 'Start from one of the nine charter families — private, shared, sunset, half-day, full-day, fishing, corporate, wedding or custom.'
                  : 'Try another view.'}
              </EmptyState>
            </Panel>
          )}
        </>
      )}

      {creating && (
        <CreateExperienceDialog
          onClose={() => setCreating(false)}
          onCreated={(id, name, warning) => {
            setCreating(false)
            toast(warning ? `${name} created as a draft · ${warning}` : `${name} created as a draft`)
            navigate(`/experiences/${id}`)
          }}
        />
      )}
    </>
  )
}
