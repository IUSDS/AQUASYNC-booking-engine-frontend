import { Link } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Notice } from '../../../ui/Notice'
import { Button } from '../../../ui/Button'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { setupChecklist } from '../../../domain/onboarding'

/**
 * Operator onboarding — the setup checklist (PRD §21): every step between a
 * new workspace and its first live reservation, each worked out from the
 * workspace rather than ticked by hand, with the way to the screen that
 * finishes it.
 */
export function OnboardingPage() {
  const state = useWorkspace()
  const steps = setupChecklist(state)
  const done = steps.filter((s) => s.done).length

  return (
    <>
      <PageHeader eyebrow="Workspace" title="Operator onboarding" sub="Complete setup before accepting live reservations." />
      <Panel>
        <PanelHead title="Setup progress" />
        <div className="px-[25px] pt-5 max-[600px]:px-4">
          <Notice>
            {done} of {steps.length} checks complete in this workspace.
          </Notice>
        </div>
        <Table label="Setup steps" className="mt-4">
          <thead>
            <tr>
              <Th>Setup step</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Open</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {steps.map((step) => (
              <tr key={step.key}>
                <Td>
                  {step.label}
                  <CellSub>{step.detail}</CellSub>
                </Td>
                <Td>
                  <StatusBadge status={step.done ? 'Configured' : 'Required'} />
                </Td>
                <Td align="right">
                  <Button as={Link} to={step.to} size="small" aria-label={`Open setup: ${step.label}`}>
                    Open setup
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>
    </>
  )
}
