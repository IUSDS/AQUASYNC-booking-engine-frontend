import { useState } from 'react'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { Modal } from '../../../ui/Modal'
import { Field, Input, Textarea } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { DocumentSheet } from '../../../components/DocumentSheet'
import { useToast } from '../../../hooks/useToast'
import { resetEmailOverride, saveEmailOverride, saveEmailSettings, saveLetterhead } from '../../../api/settings'
import { EMAIL_PLACEHOLDERS, EMAIL_TEMPLATES } from '../../../domain/settings'

/** What the preview fills placeholders with. */
const SAMPLE = { first_name: 'Charlotte', company: '', trip: 'Private half-day charter', departure: 'Fri, Sep 11 · 10:00 AM EDT', marina: 'Marina Jack, Sarasota', booking: 'AQ-1048', due_date: 'Aug 28' }

/**
 * @param {string} text
 * @param {string} company
 */
const fill = (text, company) => text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k) => (k === 'company' ? company : (SAMPLE[/** @type {keyof typeof SAMPLE} */ (k)] ?? m)))

/**
 * Email & letterhead (Screen 34): who booking emails come from and whether
 * the sending domain is proven, each email's wording with the company's own
 * overrides, and the letterhead documents and emails carry.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function EmailView({ state }) {
  const toast = useToast()
  const w = state.workspace
  const [sender, setSender] = useState({ senderName: w.email.senderName, fromAddress: w.email.fromAddress, replyTo: w.email.replyTo })
  const [head, setHead] = useState(w.letterhead)
  const [error, setError] = useState(/** @type {{ where: string, text: string } | null} */ (null))
  const [editing, setEditing] = useState(/** @type {string | null} */ (null))
  const domain = w.email.fromAddress.split('@')[1]
  const records = /** @type {const} */ ([
    ['spf', 'SPF', `TXT  ${domain}  "v=spf1 include:mail.aquasync.app ~all"`, 'Lets the platform send as you.'],
    ['dkim', 'DKIM', `CNAME  aq._domainkey.${domain}  aq.dkim.aquasync.app`, 'Signs every email so it can’t be forged.'],
    ['dmarc', 'DMARC', `TXT  _dmarc.${domain}  "v=DMARC1; p=none; rua=mailto:dmarc@${domain}"`, 'Recommended — tells inboxes what to do with mail that fails the other two.'],
  ])

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 items-start gap-5 max-[1000px]:grid-cols-1">
        <Panel className="mb-0">
          <PanelHead title="Sender" sub="Who booking emails come from, and where replies go." />
          <PanelBody className="grid gap-4">
            <Field label="Sender name" required>
              <Input value={sender.senderName} onChange={(e) => setSender({ ...sender, senderName: e.target.value })} />
            </Field>
            <Field label="From" hint={`An address at ${domain}, the verified sending domain.`} required>
              <Input value={sender.fromAddress} onChange={(e) => setSender({ ...sender, fromAddress: e.target.value })} />
            </Field>
            <Field label="Reply-to" required>
              <Input value={sender.replyTo} onChange={(e) => setSender({ ...sender, replyTo: e.target.value })} />
            </Field>
            {error?.where === 'sender' && <Notice tone="critical">{error.text}</Notice>}
            <div>
              <Button
                variant="primary"
                onClick={() => {
                  const r = saveEmailSettings(sender)
                  if (!r.ok) return setError({ where: 'sender', text: r.error })
                  setError(null)
                  toast('Sender saved')
                }}
              >
                Save sender
              </Button>
            </div>
          </PanelBody>
        </Panel>
        <Panel className="mb-0">
          <PanelHead title={`Sending domain · ${domain}`} sub="Records at your DNS provider that prove the platform may send as you." />
          <PanelBody className="grid gap-3">
            {records.map(([k, label, record, why]) => (
              <div key={k} className="rounded-[14px] bg-row-hover px-4 py-3">
                <p className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{label}</span>
                  <StatusBadge status={w.email.records[k] === 'verified' ? 'Verified' : k === 'dmarc' ? 'Recommended' : 'Missing'} />
                </p>
                <p className="mt-1 font-mono text-[11.5px] break-all text-ink-soft">{record}</p>
                <p className="mt-1 text-xs text-muted">{why}</p>
              </div>
            ))}
          </PanelBody>
        </Panel>
      </div>

      <Panel className="mb-0">
        <PanelHead title="Emails" sub="Each email’s subject and opening paragraph. The booking details, price breakdown and links are always added below, and can’t be left out." />
        <Table label="Emails">
          <thead>
            <tr>
              <Th>Email</Th>
              <Th>Subject</Th>
              <Th>Wording</Th>
              <Th>
                <span className="sr-only">Edit</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(EMAIL_TEMPLATES).map(([key, t]) => {
              const o = state.emailOverrides.find((x) => x.key === key)
              return (
                <tr key={key}>
                  <Td>
                    <span className="font-medium">{t.label}</span>
                    <CellSub>{t.when}</CellSub>
                  </Td>
                  <Td className="max-w-md text-[13px] text-ink-soft">{fill(o?.subject ?? t.subject, w.company)}</Td>
                  <Td>
                    <StatusBadge status={o ? 'Customised' : 'Standard'} />
                    {o && <CellSub>by {o.updatedBy}</CellSub>}
                  </Td>
                  <Td align="right">
                    <Button size="small" onClick={() => setEditing(key)}>
                      Edit
                    </Button>
                  </Td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      </Panel>

      <div className="grid grid-cols-2 items-start gap-5 max-[1000px]:grid-cols-1">
        <Panel className="mb-0">
          <PanelHead title="Letterhead" sub="On every document and email. Changes reach documents signed from now on; signed copies keep theirs." />
          <PanelBody className="grid gap-4">
            {/** @type {const} */ ([
              ['legalName', 'Legal name'],
              ['address', 'Registered address'],
              ['phone', 'Phone'],
              ['email', 'Email'],
              ['website', 'Website'],
              ['footer', 'Footer line'],
            ]).map(([k, label]) => (
              <Field key={k} label={label} required={k === 'legalName' || k === 'address' || k === 'email'}>
                <Input value={head[k]} onChange={(e) => setHead({ ...head, [k]: e.target.value })} />
              </Field>
            ))}
            {error?.where === 'head' && <Notice tone="critical">{error.text}</Notice>}
            <div>
              <Button
                variant="primary"
                onClick={() => {
                  const r = saveLetterhead(head)
                  if (!r.ok) return setError({ where: 'head', text: r.error })
                  setError(null)
                  toast('Letterhead saved')
                }}
              >
                Save letterhead
              </Button>
            </div>
          </PanelBody>
        </Panel>
        <div className="grid gap-2">
          <p className="text-[13px] text-muted">Preview</p>
          <DocumentSheet letterhead={head} title="Charter agreement" version="v2.1" sections={[{ heading: 'The charter', body: `${head.legalName} agrees to provide the trip described on your booking…` }]} />
        </div>
      </div>

      {editing && (
        <EmailDialog
          key={editing}
          templateKey={editing}
          state={state}
          onClose={() => setEditing(null)}
          onDone={(m) => {
            setEditing(null)
            toast(m)
          }}
        />
      )}
    </div>
  )
}

/**
 * Reword one email, with a live preview of how it reads.
 *
 * @param {{ templateKey: string, state: import('../../../api/store').WorkspaceState, onClose: () => void, onDone: (m: string) => void }} props
 */
function EmailDialog({ templateKey, state, onClose, onDone }) {
  const t = EMAIL_TEMPLATES[/** @type {keyof typeof EMAIL_TEMPLATES} */ (templateKey)]
  const o = state.emailOverrides.find((x) => x.key === templateKey)
  const [subject, setSubject] = useState(o?.subject ?? t.subject)
  const [intro, setIntro] = useState(o?.intro ?? t.intro)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const w = state.workspace

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title={t.label}
      description={t.when}
      footer={
        <>
          {o && (
            <Button
              variant="danger"
              onClick={() => {
                const r = resetEmailOverride(templateKey)
                if (!r.ok) return setError(r.error)
                onDone(`${t.label} back to the standard wording`)
              }}
            >
              Use the standard wording
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = saveEmailOverride(templateKey, { subject, intro })
              if (!r.ok) return setError(r.error)
              onDone(`${t.label} saved`)
            }}
          >
            Save wording
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-5 max-[800px]:grid-cols-1">
        <div className="grid content-start gap-4">
          <Field label="Subject" required>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field label="Opening paragraph" required>
            <Textarea value={intro} onChange={(e) => setIntro(e.target.value)} rows={5} />
          </Field>
          <p className="text-xs text-muted">Placeholders: {EMAIL_PLACEHOLDERS.map((p) => `{{${p}}}`).join(' ')}</p>
          {error && <Notice tone="critical">{error}</Notice>}
        </div>
        <div className="rounded-[18px] border border-line bg-white p-4 text-[13px]" aria-label="Email preview">
          <p className="text-xs text-muted">
            From {w.email.senderName} &lt;{w.email.fromAddress}&gt;
          </p>
          <p className="mt-1 font-semibold">{fill(subject, w.company)}</p>
          <hr className="my-3 border-line" />
          <p className="font-semibold">{w.letterhead.legalName}</p>
          <p className="mt-3 leading-relaxed whitespace-pre-line">{fill(intro, w.company)}</p>
          <p className="mt-3 rounded-lg bg-row-hover px-3 py-2 text-xs text-muted">Booking details, price breakdown and links — always included</p>
        </div>
      </div>
    </Modal>
  )
}
