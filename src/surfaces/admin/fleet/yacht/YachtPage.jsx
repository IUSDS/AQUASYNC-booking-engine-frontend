import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { YachtPreview } from '../../../../components/YachtPreview'
import { Tabs } from '../../../../ui/Tabs'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { EmptyState } from '../../../../ui/EmptyState'
import { TextLink } from '../../../../ui/TextLink'
import { StatusBadge } from '../../../../components/StatusBadge'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { lookup } from '../../../../domain/bookings'
import { TONE_CLASS, YACHT_STATUS } from '../../../../domain/status'
import { certificateWarnings } from '../../../../domain/yachts'
import {
  saveAmenities,
  saveCrewRequirements,
  saveIdentity,
  saveMedia,
  saveSpecifications,
  saveTurnaround,
  deleteYacht,
  yachtUses,
} from '../../../../api/yachts'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { listJoin } from '../../../../lib/text'
import { canStore, loadState } from '../../../../api/source'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { fleetPermissions } from '../permissions'
import { FormPanel } from '../../../../ui/FormPanel'
import { useTabDrafts } from '../../../../hooks/useTabDrafts'
import { YachtAside } from './YachtAside'
import { StatusDialog } from './StatusDialog'
import { IdentityTab } from './tabs/IdentityTab'
import { SpecificationsTab } from './tabs/SpecificationsTab'
import { MediaTab } from './tabs/MediaTab'
import { AmenitiesTab } from './tabs/AmenitiesTab'
import { CertificatesTab } from './tabs/CertificatesTab'
import { CrewRequirementsTab } from './tabs/CrewRequirementsTab'
import { TurnaroundTab } from './tabs/TurnaroundTab'
import {
  amenitiesDraft,
  crewDraft,
  identityDraft,
  mediaDraft,
  specificationsDraft,
  specificationsInput,
  turnaroundDraft,
  turnaroundInput,
} from './tabs/forms'

const identity = (/** @type {any} */ x) => x

/** A tab that saves as it goes has no form values to keep. */
const nothing = () => null

/**
 * The profile tabs (PRD §11.3 Screen 4 — "tabbed, never one long form").
 * Each knows how to turn the stored record into form values, and back.
 *
 * A `live` tab has no Save: each change in it is its own action, saved as
 * it's made — certificates are records added, corrected and renewed one at a
 * time, the API's way.
 *
 * @type {{
 *   path: string, label: string, sub: string, saveLabel?: string, live?: boolean,
 *   Component: (props: any) => import('react').ReactNode,
 *   draft: (y: any) => any, input?: (d: any) => any,
 *   save?: (id: string, input: any) => Promise<import('../../../../api/yachts').SaveResult>,
 * }[]}
 */
const TABS = [
  { path: '', label: 'Identity', sub: 'What the yacht is called and where it sails from.', saveLabel: 'Save identity', Component: IdentityTab, draft: identityDraft, save: saveIdentity },
  { path: 'specifications', label: 'Specifications', sub: 'Dimensions, build, capacity and safety. The guest ceiling is derived here.', saveLabel: 'Save specifications', Component: SpecificationsTab, draft: specificationsDraft, input: specificationsInput, save: saveSpecifications },
  { path: 'media', label: 'Media', sub: canStore('photoDetails') ? 'The photos customers see. One hero, every photo described.' : 'The photos customers see, in order. The first is the cover.', saveLabel: 'Save media', Component: MediaTab, draft: mediaDraft, save: saveMedia },
  { path: 'amenities', label: 'Amenities', sub: 'What’s aboard, from the company’s list.', saveLabel: 'Save amenities', Component: AmenitiesTab, draft: amenitiesDraft, save: saveAmenities },
  { path: 'certificates', label: 'Certificates', sub: 'Registration, insurance and survey — and anything else on file — with expiry warnings and history.', live: true, Component: CertificatesTab, draft: nothing },
  { path: 'crew', label: 'Crew requirements', sub: 'Who has to be aboard, and from what party size.', saveLabel: 'Save crew requirements', Component: CrewRequirementsTab, draft: crewDraft, save: saveCrewRequirements },
  { path: 'turnaround', label: 'Turnaround', sub: 'The time around every trip the hull is out of use.', saveLabel: 'Save turnaround', Component: TurnaroundTab, draft: turnaroundDraft, input: turnaroundInput, save: saveTurnaround },
]

/**
 * Yacht profile editor (PRD §11.3 Screen 4).
 *
 * Tabs are routes. Unsaved edits live here, above the tabs, so moving between
 * tabs never loses work — a dot marks each tab with changes, and leaving the
 * page with any asks first.
 */
export function YachtPage() {
  const { yachtId = '' } = useParams()
  // A fresh editor per yacht, so drafts never leak from one hull to another.
  return <YachtEditor key={yachtId} yachtId={yachtId} />
}

/** @param {{ yachtId: string }} props */
function YachtEditor({ yachtId }) {
  const { tab = '' } = useParams()
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const [statusOpen, setStatusOpen] = useState(/** @type {{ initial?: string } | null} */ (null))
  const [deleting, setDeleting] = useState(false)
  const [saving, setSaving] = useState(false)

  const record = state.yachts.find((y) => y.id === yachtId)
  const yacht = lookup(state).yachts.get(yachtId)
  const { draft, setDraft, discard, error, setError, dirty, dirtyTabs } = useTabDrafts(record, TABS, tab)

  // Its crew lines are read beside it, and a form must start from them.
  const loads = /** @type {const} */ ([['yachts', 'Yachts'], ['crewRules', 'Crew requirements']]).map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')
  if (waiting) return <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} />

  if (!record || !yacht) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="ship" title="No yacht here" action={<TextLink to="/fleet">Back to the fleet</TextLink>}>
          It may have been renamed, or the link is from another workspace.
        </EmptyState>
      </Panel>
    )
  }

  const current = TABS.find((t) => t.path === tab)
  if (!current) return <Navigate to={`/fleet/${yachtId}`} replace />

  const perms = fleetPermissions(state.session.role)
  const warnings = certificateWarnings(record, state.workspace.today)

  const save = async () => {
    if (!current.save) return
    setSaving(true)
    const result = await current.save(yachtId, (current.input ?? identity)(draft))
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
      <Link to="/fleet" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Fleet & yachts
      </Link>

      <PageHeader
        className="mt-4"
        eyebrow={`${yacht.fleet?.name ?? 'Fleet'} · ${yacht.category || 'Uncategorised'}`}
        title={yacht.name}
        sub={[yacht.subtitle.split(' · ')[0], yacht.marina, yacht.capacity ? `Up to ${yacht.capacity} guests` : null].filter(Boolean).join(' · ')}
      >
        <div className="mt-4 flex flex-wrap gap-1.5">
          <StatusBadge status={YACHT_STATUS[yacht.status]} />
          {warnings.map((w) => (
            <span key={w.kind} className={`inline-flex items-center rounded-[20px] px-[11px] py-1.5 text-[11px] font-medium ${TONE_CLASS[w.tone]}`}>
              {w.text}
            </span>
          ))}
        </div>
      </PageHeader>

      {/* The Media tab is the gallery itself. */}
      {current.path !== 'media' && <YachtPreview yacht={yacht} className="mb-6" />}

      <Tabs
        label="Yacht profile"
        className="mb-6"
        items={TABS.map((t) => ({
          key: t.path || 'identity',
          label: t.label,
          note: dirtyTabs.has(t.path) ? 'unsaved changes' : undefined,
          to: `/fleet/${yachtId}${t.path ? `/${t.path}` : ''}`,
          end: true,
        }))}
      />

      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-5 max-[1100px]:grid-cols-1">
        <div className="min-w-0">
          {current.live ? (
            <Panel>
              <PanelHead title={current.label} sub={current.sub} />
              <PanelBody className="grid gap-6 max-[600px]:px-4">
                <Component state={state} yacht={yacht} record={record} canEdit={perms.editProfile} />
              </PanelBody>
            </Panel>
          ) : (
            <FormPanel
              title={current.label}
              sub={current.sub}
              canEdit={perms.editProfile}
              readOnlyNote="Only an owner admin can change this profile. You can still schedule maintenance for it."
              dirty={dirty}
              error={error}
              saveLabel={current.saveLabel ?? 'Save'}
              busy={saving}
              onSave={save}
              onDiscard={discard}
            >
              <Component state={state} yacht={yacht} record={record} draft={draft} setDraft={setDraft} canEdit={perms.editProfile} />
            </FormPanel>
          )}
        </div>
        <YachtAside
          state={state}
          yacht={yacht}
          perms={perms}
          dirtyTabs={dirtyTabs}
          onChangeStatus={(initial) => setStatusOpen({ initial })}
          onDelete={() => setDeleting(true)}
        />
      </div>

      {deleting && (
        <ReasonDialog
          title={`Delete ${yacht.name}?`}
          description="A draft added by mistake."
          notice={
            yachtUses(state, yacht.id).length
              ? `${yacht.name} still has ${listJoin(yachtUses(state, yacht.id))}, so it can’t be deleted. Remove those first, or retire it instead — its history stays readable.`
              : `It has never been offered, scheduled or booked, so it can go for good with its specification and amenities. It can’t be undone.`
          }
          tone="warning"
          label=""
          askReason={false}
          confirmLabel="Delete yacht"
          confirmVariant="destructive"
          onConfirm={() => deleteYacht(yacht.id)}
          onClose={() => setDeleting(false)}
          onDone={() => {
            toast(`${yacht.name} deleted`)
            navigate('/fleet')
          }}
        />
      )}

      {statusOpen && (
        <StatusDialog
          state={state}
          yacht={yacht}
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
