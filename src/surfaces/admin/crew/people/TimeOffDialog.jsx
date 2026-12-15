import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, Field, Input, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { API_KIND_CODES, CERTIFICATE_KINDS, NEVER, UNAVAILABILITY_KINDS, kindExpires } from '../../../../domain/crew'
import { addUnavailability, saveCertificate, updateUnavailability } from '../../../../api/crew'
import { canStore, uploadLimit } from '../../../../api/source'

/**
 * Record time away, or change a stretch already recorded (`away`). If it
 * covers trips the person is on, the dialog says which, and asks before
 * recording it anyway — the trips then show a conflict on the board, rather
 * than losing their crew.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   crewId: string | null,
 *   away?: import('../../../../api/store').WorkspaceState['crewUnavailability'][number] | null,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function TimeOffDialog({ state, crewId, away = null, onClose, onDone }) {
  const active = state.crew.filter((c) => c.status === 'active')
  const [who, setWho] = useState(away?.crewId ?? crewId ?? active[0]?.id ?? '')
  const [from, setFrom] = useState(away?.from ?? state.workspace.today)
  const [to, setTo] = useState(away?.to ?? state.workspace.today)
  const [kind, setKind] = useState(away?.kind ?? 'time_off')
  const [note, setNote] = useState(away?.note ?? '')
  const [anyway, setAnyway] = useState(false)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [conflicts, setConflicts] = useState(/** @type {string[]} */ ([]))
  const [busy, setBusy] = useState(false)
  const name = state.crew.find((c) => c.id === who)?.name ?? ''

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = away ? await updateUnavailability(away.id, { from, to, kind, note }, { acknowledge: anyway }) : await addUnavailability(who, { from, to, kind, note }, { acknowledge: anyway })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      setConflicts(/** @type {{ conflicts?: string[] }} */ (result).conflicts ?? [])
      return
    }
    onDone(away ? `${name}’s time away changed` : `${name}’s time away recorded`)
  }
  const touch = () => {
    setError(null)
    setConflicts([])
    setAnyway(false)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={away ? 'Change time away' : 'Record time away'}
      description="They’re left out of every trip’s candidates on these days."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="time-off" disabled={busy}>
            {conflicts.length && anyway ? (away ? 'Save anyway' : 'Record anyway') : away ? 'Save changes' : 'Record'}
          </Button>
        </>
      }
    >
      <form id="time-off" onSubmit={submit} className="grid gap-4">
        {!crewId && (
          <Field label="Who" required>
            <Select
              value={who}
              onChange={(e) => {
                setWho(e.target.value)
                touch()
              }}
            >
              {active.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.roles.join(', ')}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="First day" required>
            <Input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value)
                if (to < e.target.value) setTo(e.target.value)
                touch()
              }}
            />
          </Field>
          <Field label="Last day" required>
            <Input
              type="date"
              value={to}
              min={from}
              onChange={(e) => {
                setTo(e.target.value)
                touch()
              }}
            />
          </Field>
        </div>
        <Field label="Why">
          <Select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value)
              setError(null)
            }}
          >
            {Object.entries(UNAVAILABILITY_KINDS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Note" hint="Optional — only staff see it.">
          <Textarea
            rows={2}
            value={note}
            onChange={(e) => {
              setNote(e.target.value)
              setError(null)
            }}
          />
        </Field>
        {error && (
          <Notice tone={conflicts.length ? 'warning' : 'critical'} title={conflicts.length ? 'This covers trips they’re on' : undefined}>
            {error}
          </Notice>
        )}
        {conflicts.length > 0 && (
          <Checkbox
            label="Record it anyway"
            description={`${conflicts.join(', ')} will show ${name} as a conflict on the board until someone else is assigned.`}
            checked={anyway}
            onChange={(e) => setAnyway(e.target.checked)}
          />
        )}
      </form>
    </Modal>
  )
}

/** The option that lets staff type a kind the lists don't have. */
const OTHER = '__other'

/**
 * Add a certificate, or renew one — renewing keeps the record and moves the
 * expiry, so the history shows each renewal. A file (a scan, a CV) can go
 * with it, PDF, JPEG or PNG.
 *
 * The kinds offered are the role certificates the console checks, the papers
 * a captain is hired on — connected, as the booking service lists them, any
 * it adds included — and anything else typed in. A CV or résumé never
 * expires; a kind typed in may not.
 *
 * @param {{
 *   person: import('../../../../api/store').WorkspaceState['crew'][number],
 *   cert: import('../../../../api/store').WorkspaceState['crew'][number]['certificates'][number] | null,
 *   today: string,
 *   kinds?: { kind: string, label: string, expires: boolean }[],
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function CertificateDialog({ person, cert, today, kinds = [], onClose, onDone }) {
  // Kinds the booking service lists that the console has no name for yet.
  const theirs = kinds.filter((k) => !(k.kind in CERTIFICATE_KINDS) && !Object.values(API_KIND_CODES).includes(k.kind))
  const listed = (/** @type {string} */ k) => k in CERTIFICATE_KINDS || theirs.some((x) => x.kind === k)
  const [choice, setChoice] = useState(cert ? (listed(cert.kind) ? cert.kind : OTHER) : (Object.keys(CERTIFICATE_KINDS).find((k) => !person.certificates.some((c) => c.kind === k)) ?? 'first_aid'))
  const [typed, setTyped] = useState(cert && !listed(cert.kind) ? cert.kind : '')
  const [number, setNumber] = useState(cert?.number ?? '')
  const [issuer, setIssuer] = useState(cert?.issuer ?? '')
  const [issuedOn, setIssuedOn] = useState(cert ? (cert.expiresOn < today ? today : cert.issuedOn) : today)
  const [expiresOn, setExpiresOn] = useState(cert && cert.expiresOn !== NEVER ? cert.expiresOn : '')
  const [file, setFile] = useState(/** @type {File | null} */ (null))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const renewing = Boolean(cert)
  const kind = choice === OTHER ? typed.trim() : choice
  const known = CERTIFICATE_KINDS[kind]
  const fromThem = theirs.find((x) => x.kind === kind)
  // A role certificate is checked in full; papers need less; one typed in, least.
  const strict = Boolean(known) && !known.papers
  const lapses = fromThem ? fromThem.expires : kindExpires(kind)
  const label = fromThem?.label ?? (known ? known.label : kind || 'certificate')
  const roleKinds = Object.entries(CERTIFICATE_KINDS).filter(([, k]) => !k.papers)
  const papers = Object.entries(CERTIFICATE_KINDS).filter(([, k]) => k.papers)
  /** @param {() => void} fn */
  const touch = (fn) => {
    fn()
    setError(null)
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await saveCertificate(person.id, cert?.id ?? null, { kind, number, issuer, issuedOn, expiresOn: lapses ? expiresOn : '' }, file)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(renewing ? `${label} updated` : `${label} added${file ? ' with its file' : ''}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={renewing ? `Renew ${label}` : `Add a certificate for ${person.name}`}
      description={renewing ? (lapses ? 'Enter the new expiry from the renewed certificate.' : 'Correct its details, or attach a newer file.') : undefined}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="certificate" disabled={busy}>
            {busy ? 'Saving…' : renewing ? 'Save' : 'Add certificate'}
          </Button>
        </>
      }
    >
      <form id="certificate" onSubmit={submit} className="grid gap-4">
        <Field label="Certificate" required>
          <Select value={choice} disabled={renewing} onChange={(e) => touch(() => setChoice(e.target.value))}>
            <optgroup label="For a role">
              {roleKinds.map(([value, k]) => (
                <option key={value} value={value}>
                  {k.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Captain’s papers">
              {papers.map(([value, k]) => (
                <option key={value} value={value}>
                  {k.label}
                </option>
              ))}
              {theirs.map((k) => (
                <option key={k.kind} value={k.kind}>
                  {k.label}
                </option>
              ))}
            </optgroup>
            <option value={OTHER}>Something else…</option>
          </Select>
        </Field>
        {choice === OTHER ? (
          <Field label="What is it?" required hint="Any certificate or paper — STCW Proficiency in Survival Craft, a boating safety card.">
            <Input value={typed} disabled={renewing} maxLength={64} onChange={(e) => touch(() => setTyped(e.target.value))} />
          </Field>
        ) : (
          <p className="-mt-2 text-xs text-muted">{known?.note ?? (fromThem ? (fromThem.expires ? 'Listed by the booking service.' : 'Listed by the booking service. It never expires.') : '')}</p>
        )}
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          {canStore('certificateNumbers') && (
            <>
              <Field label="Number" required={strict} hint={strict ? undefined : 'Optional.'}>
                <Input value={number} onChange={(e) => touch(() => setNumber(e.target.value))} />
              </Field>
              <Field label="Issued by">
                <Input value={issuer} onChange={(e) => touch(() => setIssuer(e.target.value))} placeholder="U.S. Coast Guard NMC" />
              </Field>
            </>
          )}
          <Field label="Issued" required={strict} hint={strict ? undefined : 'Optional.'}>
            <Input type="date" value={issuedOn} onChange={(e) => touch(() => setIssuedOn(e.target.value))} />
          </Field>
          {lapses ? (
            <Field label="Expires" required={Boolean(known) || Boolean(fromThem)} hint={known || fromThem ? undefined : 'Blank if it never lapses.'}>
              <Input type="date" value={expiresOn} min={issuedOn || undefined} onChange={(e) => touch(() => setExpiresOn(e.target.value))} />
            </Field>
          ) : (
            <p className="self-end pb-2 text-[13px] text-muted">It never expires, and doesn’t decide what they can crew.</p>
          )}
        </div>
        <Field label={renewing ? 'New file' : 'File'} hint={renewing ? `Optional — it replaces the file on record. PDF, JPEG or PNG, up to ${uploadLimit(25)} MB.` : `Optional — the scan, or the CV itself. PDF, JPEG or PNG, up to ${uploadLimit(25)} MB. It can be attached later.`}>
          <Input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => touch(() => setFile(e.target.files?.[0] ?? null))} className="py-2" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
