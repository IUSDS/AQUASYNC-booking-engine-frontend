import { useRef, useState } from 'react'
import { Button } from '../../../../src/ui/Button'
import { Input, Select } from '../../../../src/ui/Field'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel, PanelHead } from '../../../../src/ui/Panel'
import { CellSub, Table, Td, Th } from '../../../../src/ui/Table'
import { Tabs } from '../../../../src/ui/Tabs'
import { addFile, markSigned, setAccess } from '../lib/actions'
import { usePreview } from '../lib/context'
import { staffOf, yachtOf } from '../lib/rules'
import { dayFull } from '../lib/time'
import { A, Release, Tag } from '../parts'
import { Compare } from '../compare'

const ACCESS = ['Firm only', 'Buyer’s side', 'Seller’s side', 'Both sides']

export function Documents() {
  const { db, act, open } = usePreview()
  const [view, setView] = useState(open.id === 'signing' ? 'signing' : 'files')
  return (
    <>
      <PageHeader title="Documents" sub="Every file sits on a listing or a sale, with a clear answer to who can open it." />
      <Tabs className="mb-5" label="Documents" value={view} onChange={setView} items={[{ key: 'files', label: 'Files', count: db.files.length }, { key: 'signing', label: 'Signing', count: db.signing.filter((g) => g.state !== 'Signed').length }]} />
      {view === 'files' ? <FileList /> : (
        <Panel><PanelHead title={<>Out for signature<Release n={2} /><Compare id="signing" /></>} sub="From the firm’s own templates. We don’t supply contract forms." /><Table label="Out for signature"><thead><tr><Th>Document</Th><Th>Waiting for</Th><Th>Sent</Th><Th>State</Th><Th /></tr></thead><tbody>{db.signing.map((g) => <tr key={g.id}><Td className="font-medium">{g.what}</Td><Td>{g.who}</Td><Td className="whitespace-nowrap">{dayFull(g.sent)}</Td><Td><Tag>{g.state}</Tag></Td><Td align="right">{g.state !== 'Signed' && <Button size="small" onClick={() => act(markSigned(g.id))}>Record as signed</Button>}</Td></tr>)}</tbody></Table></Panel>
      )}
    </>
  )
}

/** Files for the whole firm, or for one listing or sale. */
export function FileList({ of = '', id = '' }) {
  const { db, act } = usePreview()
  const [q, setQ] = useState('')
  const pick = useRef(/** @type {HTMLInputElement | null} */ (null))
  const list = db.files.filter((f) => (!of || (f.for === of && f.ref === id)) && `${f.name} ${f.kind}`.toLowerCase().includes(q.toLowerCase()))
  const place = (f) => (f.for === 'sale' ? [`/sales/${f.ref}`, `Sale of ${yachtOf(db, db.sales.find((s) => s.id === f.ref).listing).name}`] : [`/listings/${f.ref}`, yachtOf(db, f.ref).name])
  const add = (/** @type {File | undefined} */ file) => {
    if (!file) return
    const survey = /survey/i.test(file.name)
    act(addFile({ name: file.name, kind: survey ? 'Survey' : 'Other', for: of || 'listing', ref: id || 'solenne', access: survey ? 'Buyer’s side' : 'Firm only', size: file.size > 1e6 ? `${(file.size / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1000))} KB` }))
  }
  return (
    <Panel><PanelHead title={<>Files<Compare id="files" /></>} sub="A survey starts out private to the buyer’s side" action={<><input ref={pick} type="file" className="hidden" aria-label="Choose a file" onChange={(e) => { add(e.target.files?.[0]); e.target.value = '' }} /><Button onClick={() => pick.current?.click()}>Add a file</Button></>} />
      {!of && <div className="px-[25px] py-4"><Input aria-label="Search files" className="max-w-72" placeholder="Name or kind" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      <Table label="Files"><thead><tr><Th>File</Th>{!of && <Th>Belongs to</Th>}<Th>Who can open it</Th><Th>Added</Th></tr></thead><tbody>
        {list.map((f) => <tr key={f.id}><Td><span className="font-medium">{f.name}</span><CellSub>{f.kind}, {f.size}</CellSub></Td>{!of && <Td className="whitespace-nowrap"><A to={place(f)[0]}>{place(f)[1]}</A></Td>}<Td><Select aria-label={`Who can open ${f.name}`} className="w-40! py-2!" value={f.access} onChange={(e) => act(setAccess(f.id, e.target.value))}>{ACCESS.map((a) => <option key={a}>{a}</option>)}</Select></Td><Td className="whitespace-nowrap">{dayFull(f.at)}<CellSub>{staffOf(db, f.by).name}</CellSub></Td></tr>)}
        {!list.length && <tr><Td colSpan={4} className="text-muted">No files yet.</Td></tr>}
      </tbody></Table>
    </Panel>
  )
}
