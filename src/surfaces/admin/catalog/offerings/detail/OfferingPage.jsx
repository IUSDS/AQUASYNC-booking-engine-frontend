import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../../../ui/PageHeader'
import { Panel } from '../../../../../ui/Panel'
import { EmptyState } from '../../../../../ui/EmptyState'
import { TextLink } from '../../../../../ui/TextLink'
import { FormPanel } from '../../../../../ui/FormPanel'
import { StatusBadge } from '../../../../../components/StatusBadge'
import { useWorkspace } from '../../../../../hooks/useWorkspace'
import { useToast } from '../../../../../hooks/useToast'
import { useTabDrafts } from '../../../../../hooks/useTabDrafts'
import { lookup } from '../../../../../domain/bookings'
import { OFFERING_STATUS } from '../../../../../domain/status'
import { MODES, durationLabel, priceLabel } from '../../../../../domain/experiences'
import { notSellingReason, offeringDeleteProblem } from '../../../../../domain/catalog'
import { apiPricing } from '../../../../../domain/rates'
import { CONNECTED, canStore, loadState } from '../../../../../api/source'
import { ModuleLoad } from '../../../../../components/ModuleLoad'
import { discardOffering, saveOffering } from '../../../../../api/catalog'
import { catalogPermissions, READ_ONLY_NOTE } from '../../permissions'
import { DeleteDraftDialog } from '../../DeleteDraftDialog'
import { OfferingForm } from './OfferingForm'
import { OfferingAside } from './OfferingAside'
import { OnlinePanel } from './OnlinePanel'
import { OfferingStatusDialog } from './OfferingStatusDialog'
import { offeringDraft, offeringInput } from './forms'

const FORM = [{ path: '', draft: offeringDraft }]

/**
 * Offering detail (PRD §11.3 Screen 9): configure the intersection — this
 * experience on this yacht. Everything left blank inherits, and says from
 * where; the side panel carries the activation checklist.
 */
export function OfferingPage() {
  const { offeringId = '' } = useParams()
  const state = useWorkspace()
  // Its crew lines are read beside it, and the form must start from them.
  const loads = /** @type {const} */ ([['offerings', 'Offerings'], ['crewRules', 'Crew requirements']]).map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')
  if (waiting) return <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} />
  return <OfferingEditor key={offeringId} offeringId={offeringId} />
}

/** @param {{ offeringId: string }} props */
function OfferingEditor({ offeringId }) {
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState(/** @type {{ kind: 'status', initial?: string } | { kind: 'discard' } | null} */ (null))
  const [saving, setSaving] = useState(false)
  const record = state.offerings.find((o) => o.id === offeringId)
  const offering = lookup(state).resolvedOfferings.get(offeringId)
  const { draft, setDraft, discard, error, setError, dirty } = useTabDrafts(record, FORM, '')

  if (!record || !offering || !draft) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="grid" title="No offering here" action={<TextLink to="/offerings">Back to the matrix</TextLink>}>
          It may have been deleted as an unused draft, or the link is from another workspace.
        </EmptyState>
      </Panel>
    )
  }

  const perms = catalogPermissions(state.session.role)
  const reason = notSellingReason(offering)
  const x = offering.experience
  const save = async () => {
    setSaving(true)
    const result = await saveOffering(offeringId, offeringInput(draft))
    setSaving(false)
    if (!result.ok) return setError(result.error)
    discard()
    toast('Offering saved')
  }

  return (
    <>
      <Link to="/offerings" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Offering matrix
      </Link>

      <PageHeader
        className="mt-4"
        eyebrow={`Offering · ${offering.yacht.fleet?.name ?? 'Fleet'}`}
        title={offering.headline || offering.name}
        sub={[
          offering.headline ? offering.name : null,
          MODES[/** @type {keyof typeof MODES} */ (x.mode)]?.long,
          durationLabel(x),
          `up to ${offering.capacity.value} guests`,
          // Connected, there is no base rate: the rate card prices each booking.
          apiPricing() ? null : offering.price.amount ? priceLabel(offering.price.amount, x) : 'no rate yet',
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <div className="mt-4 flex flex-wrap gap-1.5">
          <StatusBadge status={OFFERING_STATUS[/** @type {keyof typeof OFFERING_STATUS} */ (offering.status)]} />
          {reason && <StatusBadge status="Not selling" />}
        </div>
      </PageHeader>

      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-5 max-[1100px]:grid-cols-1">
        <div className="min-w-0">
          <FormPanel
            title="This pairing’s settings"
            sub={canStore('offeringExtras') ? 'Blank means inherit — from the tour type, or the yacht. Each field says what it would use.' : 'Blank means inherit — from the tour type, or the yacht. Once this offering has its own value, it can change but not go back.'}
            canEdit={perms.edit}
            readOnlyNote={READ_ONLY_NOTE}
            dirty={dirty}
            error={error}
            saveLabel="Save offering"
            busy={saving}
            onSave={save}
            onDiscard={discard}
          >
            <OfferingForm state={state} offering={offering} draft={draft} setDraft={setDraft} canEdit={perms.edit} />
          </FormPanel>
          {CONNECTED && <OnlinePanel offering={offering} today={state.workspace.today} />}
        </div>
        <OfferingAside
          state={state}
          offering={offering}
          perms={perms}
          onChangeStatus={(initial) => setDialog({ kind: 'status', initial })}
          onDiscard={() => setDialog({ kind: 'discard' })}
        />
      </div>

      {dialog?.kind === 'status' && (
        <OfferingStatusDialog
          state={state}
          offering={offering}
          initial={dialog.initial}
          onClose={() => setDialog(null)}
          onDone={(message) => {
            setDialog(null)
            toast(message)
          }}
        />
      )}
      {dialog?.kind === 'discard' && (
        <DeleteDraftDialog
          title="Delete this draft offering?"
          description={offering.name}
          problem={offeringDeleteProblem(state, offeringId)}
          confirmLabel="Delete draft"
          onDelete={() => discardOffering(offeringId)}
          instead={perms.changeStatus ? { label: 'Retire it instead', onClick: () => setDialog({ kind: 'status', initial: 'retired' }) } : null}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            toast(`${offering.name} deleted`)
            navigate('/offerings', { replace: true })
          }}
        >
          <p>Nothing was ever scheduled, priced or sold on it, so nothing is lost. The cell in the matrix goes back to “not offered”.</p>
          <p>This can’t be undone.</p>
        </DeleteDraftDialog>
      )}
    </>
  )
}
