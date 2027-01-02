import { useState } from 'react'
import { Avatar } from '../../../../src/ui/Avatar'
import { Button } from '../../../../src/ui/Button'
import { CheckList } from '../../../../src/ui/CheckList'
import { ChoiceCards, Field, Input, Select, Textarea } from '../../../../src/ui/Field'
import { Modal } from '../../../../src/ui/Modal'
import { Notice } from '../../../../src/ui/Notice'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../../src/ui/Panel'
import { Tabs } from '../../../../src/ui/Tabs'
import { invite, patchStaff, saveSettings, setDuty } from '../lib/actions'
import { usePreview } from '../lib/context'
import { FIRM, FORMS } from '../lib/data'
import { staffOf } from '../lib/rules'
import { Toggle } from '../parts'
import { Compare } from '../compare'

export function Firm() {
  const { db } = usePreview()
  const [tab, setTab] = useState('people')
  const admin = staffOf(db, db.me).admin
  return (
    <>
      <PageHeader title={<>Settings<Compare id="people" /></>} sub="People, the company, and what new sales start with." />
      <Tabs className="mb-5" label="Settings" value={tab} onChange={setTab} items={[['people', 'People'], ['company', 'Company'], ['sales', 'Sales defaults'], ['lists', 'Checklists and reasons']].map(([key, label]) => ({ key, label }))} />
      {!admin && <Notice className="mb-5">You can see everything here. Only a firm admin can change it. Open the round button at the top right and sign in as Owen to try it.</Notice>}
      <fieldset disabled={!admin} className="min-w-0">
        {tab === 'people' && <People admin={admin} />}
        {tab === 'company' && <Company />}
        {tab === 'sales' && <Defaults />}
        {tab === 'lists' && <Lists />}
      </fieldset>
    </>
  )
}

function People({ admin }) {
  const { db, act } = usePreview()
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ name: '', email: '' })
  return (
    <>
      <Panel><PanelHead title="People" sub="Everyone sees every listing, buyer and sale. Private notes stay with whoever wrote them." action={<Button variant="primary" onClick={() => setOpen(true)}>Invite someone</Button>} />
        <ul className="divide-y divide-line-soft/60">{db.staff.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-[25px] py-4"><Avatar name={s.name} /><span className="min-w-44 flex-1"><span className="block font-medium">{s.name}</span><span className="text-[13px] text-muted">{s.active ? (s.invited ? 'Invited' : s.role) : 'No longer at the firm'}, {s.email}</span></span>
            <label className="flex items-center gap-2 text-[13px]">Firm admin <Toggle on={s.admin} label={`${s.name} is a firm admin`} onChange={() => admin && s.id !== db.me && act(patchStaff(s.id, { admin: !s.admin }, `${s.name} ${s.admin ? 'is no longer' : 'is now'} a firm admin`))} /></label>
            <label className="flex items-center gap-2 text-[13px]">Licensed broker <Toggle on={s.licensed} label={`${s.name} is a licensed broker`} onChange={() => admin && act(patchStaff(s.id, { licensed: !s.licensed }, 'Saved'))} /></label>
            {s.id !== db.me && <Button size="small" onClick={() => act(patchStaff(s.id, { active: !s.active }, s.active ? `${s.name} can no longer sign in` : `${s.name} can sign in again`))}>{s.active ? 'Remove access' : 'Give access back'}</Button>}
          </li>
        ))}</ul>
      </Panel>
      <Panel><PanelHead title="Duty broker" sub="Gets enquiries that belong to nobody else" /><PanelBody><div className="max-w-sm"><Field label="On duty"><Select value={db.duty} onChange={(e) => act(setDuty(e.target.value))}>{db.staff.filter((s) => s.active && !s.invited).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field></div></PanelBody></Panel>
      <Modal open={open} onClose={() => setOpen(false)} title="Invite someone" description="They choose their own password and set up a second step to sign in." footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" disabled={!f.name || !f.email.includes('@')} onClick={() => { act(invite(f.name, f.email)); setOpen(false); setF({ name: '', email: '' }) }}>Prepare invitation</Button></>}>
        <div className="grid gap-4"><Field label="Name" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Work email" required><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field></div>
      </Modal>
    </>
  )
}

function Company() {
  const { db, act } = usePreview()
  return (
    <Panel><PanelHead title="Company" sub="Shown on listing pages and in everything clients receive" /><PanelBody><div className="grid max-w-3xl grid-cols-2 gap-4 max-[600px]:grid-cols-1">
      <Field label="Name"><Input defaultValue={FIRM.legal} /></Field><Field label="City"><Input defaultValue={FIRM.place} /></Field><Field label="Phone"><Input defaultValue={FIRM.phone} /></Field><Field label="Email"><Input defaultValue={FIRM.email} /></Field>
      <Field label="Brand color" hint="Open a public listing page to see it"><Input type="color" className="h-12 p-1.5!" value={db.settings.accent} onChange={(e) => act((x) => { x.settings.accent = e.target.value })} /></Field>
    </div><Button variant="primary" className="mt-5" onClick={() => act(saveSettings({}))}>Save</Button></PanelBody></Panel>
  )
}

function Defaults() {
  const { db, act } = usePreview()
  const s = db.settings
  return (
    <Panel><PanelHead title="What a new sale starts with" sub="Each can still be changed on the sale itself" /><PanelBody className="grid gap-6">
      <ChoiceCards legend="Contract form" name="form" columns={2} value={s.form} onChange={(form) => act(saveSettings({ form }))} options={Object.entries(FORMS).map(([value, f]) => ({ value, label: f.name, description: `Decision after ${f.decisionDays} days, deposit after ${f.depositDays} business days. On this form, ${f.text}.` }))} />
      <div className="max-w-xs"><Field label="House keeps, %" hint="Of our share, before brokers"><Input type="number" min={0} max={100} value={s.house} onChange={(e) => act((x) => { x.settings.house = Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} /></Field></div>
      <CheckList legend="Remind the owner of a date" options={[7, 5, 3, 1].map((n) => ({ id: String(n), label: `${n} ${n === 1 ? 'day' : 'days'} before` }))} value={s.remind.map(String)} onChange={(v) => act(saveSettings({ remind: v.map(Number) }))} />
    </PanelBody></Panel>
  )
}

function Lists() {
  const { db, act } = usePreview()
  const [a, setA] = useState(db.settings.checklist.join('\n'))
  const [b, setB] = useState(db.settings.lost.join('\n'))
  const lines = (/** @type {string} */ t) => t.split('\n').map((x) => x.trim()).filter(Boolean)
  return (
    <Panel><PanelHead title="Checklists and reasons" sub="One per line" /><PanelBody><div className="grid grid-cols-2 gap-5 max-[800px]:grid-cols-1"><Field label="Before a sale can close"><Textarea rows={9} value={a} onChange={(e) => setA(e.target.value)} /></Field><Field label="Why a buyer was lost"><Textarea rows={9} value={b} onChange={(e) => setB(e.target.value)} /></Field></div><Button variant="primary" className="mt-5" onClick={() => act(saveSettings({ checklist: lines(a), lost: lines(b) }, 'Saved. New sales will use this checklist.'))}>Save</Button></PanelBody></Panel>
  )
}
