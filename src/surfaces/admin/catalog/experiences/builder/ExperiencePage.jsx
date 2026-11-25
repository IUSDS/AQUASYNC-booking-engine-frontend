import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../../../ui/PageHeader'
import { Tabs } from '../../../../../ui/Tabs'
import { Panel } from '../../../../../ui/Panel'
import { EmptyState } from '../../../../../ui/EmptyState'
import { TextLink } from '../../../../../ui/TextLink'
import { FormPanel } from '../../../../../ui/FormPanel'
import { StatusBadge } from '../../../../../components/StatusBadge'
import { useWorkspace } from '../../../../../hooks/useWorkspace'
import { useToast } from '../../../../../hooks/useToast'
import { useTabDrafts } from '../../../../../hooks/useTabDrafts'
import { EXPERIENCE_STATUS } from '../../../../../domain/status'
import { MODES, durationLabel, priceLabel } from '../../../../../domain/experiences'
import { familyLabel } from '../../../../../domain/families'
import { deleteExperience, saveCommercial, saveGovernance, saveGuestExperience, saveOperational } from '../../../../../api/tourTypes'
import { experienceDeleteProblem } from '../../../../../domain/catalog'
import { canStore, loadState } from '../../../../../api/source'
import { ModuleLoad } from '../../../../../components/ModuleLoad'
import { catalogPermissions, READ_ONLY_NOTE } from '../../permissions'
import { CommercialTab } from './CommercialTab'
import { OperationalTab } from './OperationalTab'
import { GuestExperienceTab } from './GuestExperienceTab'
import { GovernanceTab } from './GovernanceTab'
import { ExperienceAside } from './ExperienceAside'
import { ExperienceStatusDialog } from './ExperienceStatusDialog'
import { DeleteDraftDialog } from '../../DeleteDraftDialog'
import {
  commercialDraft,
  commercialInput,
  experienceDraft,
  experienceInput,
  governanceDraft,
  governanceInput,
  operationalDraft,
  operationalInput,
} from './forms'

/**
 * The tour type builder's four faces (SDD Figure 5-1): commercial settings
 * decide what it costs, operational how it runs, experience what the guest
 * gets and is asked, governance when it may be sold.
 *
 * @type {{
 *   path: string, label: string, sub: string, saveLabel: string,
 *   Component: (props: any) => import('react').ReactNode,
 *   draft: (x: any) => any, input: (d: any) => any,
 *   save: (id: string, input: any) => Promise<import('../../../../../api/tourTypes').SaveResult>,
 * }[]}
 */
const TABS = [
  { path: '', label: 'Commercial', sub: 'What it costs and on what terms. Offerings inherit these unless they set their own.', saveLabel: 'Save commercial', Component: CommercialTab, draft: commercialDraft, input: commercialInput, save: saveCommercial },
  { path: 'operational', label: 'Operational', sub: 'How the trip runs: mode, length, variants, the time around it and its crew.', saveLabel: 'Save operational', Component: OperationalTab, draft: operationalDraft, input: operationalInput, save: saveOperational },
  { path: 'experience', label: 'Experience', sub: 'What guests read, see, can add and are asked.', saveLabel: 'Save experience', Component: GuestExperienceTab, draft: experienceDraft, input: experienceInput, save: saveGuestExperience },
  { path: 'governance', label: 'Governance', sub: 'When it may be sold, what happens in bad weather, and who it suits.', saveLabel: 'Save governance', Component: GovernanceTab, draft: governanceDraft, input: governanceInput, save: saveGovernance },
]

/**
 * Tour type builder (PRD §11.3 Screen 7) — the richest configuration surface
 * in the platform: define the experience once for the whole fleet.
 *
 * Tabs are routes and unsaved edits survive moving between them; the side
 * panel holds the publish checklist and where the experience is offered.
 */
export function ExperiencePage() {
  const { experienceId = '' } = useParams()
  return <ExperienceEditor key={experienceId} experienceId={experienceId} />
}

/** @param {{ experienceId: string }} props */
function ExperienceEditor({ experienceId }) {
  const { tab = '' } = useParams()
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const [statusOpen, setStatusOpen] = useState(/** @type {{ initial?: string } | null} */ (null))
  const [deleting, setDeleting] = useState(false)
  const [saving, setSaving] = useState(false)
  const experience = state.experiences.find((x) => x.id === experienceId)
  const { draft, setDraft, discard, error, setError, dirty, dirtyTabs } = useTabDrafts(experience, TABS, tab)

  // The builder picks from the add-on catalog and the policy library, so it waits for those too.
  const loads = /** @type {const} */ ([['tourTypes', 'Tour types'], ['addOns', 'Add-ons'], ['policies', 'Policies'], ['crewRules', 'Crew requirements']]).map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')
  if (waiting) return <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} />

  if (!experience) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="ship" title="No experience here" action={<TextLink to="/experiences">Back to experiences</TextLink>}>
          It may have been renamed, or the link is from another workspace.
        </EmptyState>
      </Panel>
    )
  }
  const current = TABS.find((t) => t.path === tab)
  if (!current) return <Navigate to={`/experiences/${experienceId}`} replace />

  const perms = catalogPermissions(state.session.role)
  const mode = MODES[/** @type {keyof typeof MODES} */ (experience.mode)]
  const save = async () => {
    setSaving(true)
    const result = await current.save(experienceId, current.input(draft))
    setSaving(false)
    if (!result.ok) {
      // Part of it saved (the API took some steps and refused one): the form starts again from what's saved.
      if (result.discard) discard()
      return setError(result.error)
    }
    discard()
    toast(result.warning ? `${current.label} saved · ${result.warning}` : `${current.label} saved`)
  }
  const Component = current.Component

  return (
    <>
      <Link to="/experiences" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Experiences
      </Link>

      <PageHeader
        className="mt-4"
        eyebrow={`${familyLabel(experience.family)} · tour type`}
        title={experience.name}
        sub={[mode?.long, durationLabel(experience), canStore('tourTypePricing') && priceLabel(experience.defaultPrice, experience)].filter(Boolean).join(' · ')}
      >
        <div className="mt-4 flex flex-wrap gap-1.5">
          <StatusBadge status={EXPERIENCE_STATUS[/** @type {keyof typeof EXPERIENCE_STATUS} */ (experience.status)]} />
          {!experience.onlineBooking && <StatusBadge status="Quote only" />}
        </div>
      </PageHeader>

      <Tabs
        label="Tour type builder"
        className="mb-6"
        items={TABS.map((t) => ({
          key: t.path || 'commercial',
          label: t.label,
          note: dirtyTabs.has(t.path) ? 'unsaved changes' : undefined,
          to: `/experiences/${experienceId}${t.path ? `/${t.path}` : ''}`,
          end: true,
        }))}
      />

      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-5 max-[1100px]:grid-cols-1">
        <div className="min-w-0">
          <FormPanel
            title={current.label}
            sub={current.sub}
            canEdit={perms.edit}
            readOnlyNote={READ_ONLY_NOTE}
            dirty={dirty}
            error={error}
            saveLabel={current.saveLabel}
            busy={saving}
            onSave={save}
            onDiscard={discard}
          >
            <Component state={state} experience={experience} draft={draft} setDraft={setDraft} canEdit={perms.edit} />
          </FormPanel>
        </div>
        <ExperienceAside
          state={state}
          experience={experience}
          perms={perms}
          dirtyTabs={dirtyTabs}
          onChangeStatus={(initial) => setStatusOpen({ initial })}
          onDelete={() => setDeleting(true)}
        />
      </div>

      {deleting && (
        <DeleteDraftDialog
          title="Delete this draft experience?"
          description={experience.name}
          problem={experienceDeleteProblem(state, experience.id)}
          confirmLabel="Delete draft"
          onDelete={() => deleteExperience(experience.id)}
          instead={{
            label: 'Retire it instead',
            onClick: () => {
              setDeleting(false)
              setStatusOpen({ initial: 'retired' })
            },
          }}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            toast(`${experience.name} deleted`)
            navigate('/experiences', { replace: true })
          }}
        >
          <p>Nothing sells, schedules or prices it, so nothing is lost. Its lengths, and the add-ons and documents it offers, go with it.</p>
          <p>This can’t be undone.</p>
        </DeleteDraftDialog>
      )}

      {statusOpen && (
        <ExperienceStatusDialog
          state={state}
          experience={experience}
          initial={statusOpen.initial}
          onClose={() => setStatusOpen(null)}
          onDone={(message) => {
            setStatusOpen(null)
            toast(message)
          }}
        />
      )}
    </>
  )
}

