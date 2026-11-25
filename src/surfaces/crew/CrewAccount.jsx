import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { initialsOf } from '../../lib/text'
import { Field, Input } from '../../ui/Field'
import { StatusBadge } from '../../components/StatusBadge'
import { useToast } from '../../hooks/useToast'
import { requestPasswordReset, SAMPLE_PASSWORD, setSimulatedOffline, signInCrew, signOutCrew, syncQueue, updateMyProfile } from '../../api/crewApp'
import { certificateStatus, kindOf } from '../../domain/crew'
import { formatCalendarDate, formatTime } from '../../domain/time'
import { myWork } from '../../domain/crewApp'
import { useCrew } from './useCrew'

const ACTION_WORDS = { accept: 'Accept offer', decline: 'Decline offer', depart: 'Mark away', return: 'Mark back' }

/**
 * Sign-in (Screen 1): email and password — and a reset that says the same
 * thing whether or not the email is on a roster.
 */
export function CrewLoginPage() {
  const { person } = useCrew()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [resetting, setResetting] = useState(false)
  const [sent, setSent] = useState(false)
  if (person) return <Navigate to="/crew-app" replace />

  /** @param {import('react').FormEvent} e */
  const signIn = (e) => {
    e.preventDefault()
    const r = signInCrew({ email, password })
    if (!r.ok) setError(r.error)
  }
  /** @param {import('react').FormEvent} e */
  const reset = (e) => {
    e.preventDefault()
    const r = requestPasswordReset(email)
    if (!r.ok) return setError(r.error)
    setError(null)
    setSent(true)
  }

  return (
    <main className="grid min-h-svh place-items-center bg-shell px-4 py-10 text-ink">
      <div className="w-full max-w-[400px]">
        <p className="text-center font-display text-[26px] font-medium tracking-[-0.6px]">
          Aqua<span className="text-wordmark">Sync</span> <span className="text-muted">Crew</span>
        </p>
        <div className="mt-6 rounded-[24px] border border-white/60 bg-white/90 p-6 shadow-[0_12px_32px_#17263814]">
          {resetting ? (
            sent ? (
              <div className="grid gap-4">
                <h1 className="text-lg font-semibold">Check your email</h1>
                <p className="text-sm text-ink-soft">If {email.trim()} is on a crew roster, a link to set a new password is on its way. It works for an hour.</p>
                <Button size="large" onClick={() => (setResetting(false), setSent(false))}>
                  Back to sign in
                </Button>
              </div>
            ) : (
              <form className="grid gap-4" onSubmit={reset} noValidate>
                <h1 className="text-lg font-semibold">Reset your password</h1>
                <Field label="Email">
                  <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                {error && <Notice tone="critical">{error}</Notice>}
                <Button type="submit" size="large" variant="primary">
                  Send a reset link
                </Button>
                <button type="button" className="text-sm font-medium text-accent" onClick={() => (setResetting(false), setError(null))}>
                  Back to sign in
                </button>
              </form>
            )
          ) : (
            <form className="grid gap-4" onSubmit={signIn} noValidate>
              <h1 className="text-lg font-semibold">Sign in</h1>
              <Field label="Email">
                <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Password">
                <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              {error && <Notice tone="critical">{error}</Notice>}
              <Button type="submit" size="large" variant="primary">
                Sign in
              </Button>
              <button type="button" className="text-sm font-medium text-accent" onClick={() => (setResetting(true), setError(null))}>
                Forgot your password?
              </button>
            </form>
          )}
        </div>
        <p className="mt-4 text-center text-xs leading-relaxed text-muted">
          Sample workspace: sign in with any crew member’s email — emma.rodriguez@kokomoyachts.example, say — and the password “{SAMPLE_PASSWORD}”.
        </p>
      </div>
    </main>
  )
}

/** The browser's install prompt, when it offers one. */
function useInstallPrompt() {
  const [prompt, setPrompt] = useState(/** @type {any} */ (null))
  useEffect(() => {
    /** @param {Event} e */
    const keep = (e) => {
      e.preventDefault()
      setPrompt(e)
    }
    window.addEventListener('beforeinstallprompt', keep)
    return () => window.removeEventListener('beforeinstallprompt', keep)
  }, [])
  return prompt
}

/**
 * Profile (Screen 7): your photo and number, your certificates, signal and
 * sync, and signing out.
 */
export function CrewProfilePage() {
  const { state, person, online, queue } = useCrew()
  const toast = useToast()
  const install = useInstallPrompt()
  const [phone, setPhone] = useState(person?.phone ?? '')
  const [photo, setPhoto] = useState(person?.photo ?? null)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  if (!person) return null
  const today = state.workspace.today
  const past = myWork(state, person.id).past.length
  const dirty = phone !== person.phone || photo !== person.photo

  /** @param {import('react').ChangeEvent<HTMLInputElement>} e */
  const pick = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) return setError('Choose a photo — a JPEG or PNG.')
    if (file.size > 300 * 1024) return setError('That photo is too large — use one under 300 KB.')
    const reader = new FileReader()
    reader.onload = () => {
      setError(null)
      setPhoto(String(reader.result))
    }
    reader.readAsDataURL(file)
  }
  const save = () => {
    const r = updateMyProfile({ phone, photo })
    if (!r.ok) return setError(r.error)
    setError(null)
    toast('Your details are saved')
  }
  const sync = () => {
    const r = syncQueue()
    toast(r.conflicts ? `${r.synced} sent · ${r.conflicts} couldn’t be` : `${r.synced} action${r.synced === 1 ? '' : 's'} sent`)
  }

  return (
    <div className="grid gap-5">
      <section className="flex items-center gap-4">
        {photo ? <img src={photo} alt="" className="size-16 rounded-full object-cover" /> : (
          <span aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-full bg-[#e6edfc] text-lg font-semibold text-[#3761a2]">
            {initialsOf(person.name)}
          </span>
        )}
        <div>
          <h1 className="font-display text-[24px] leading-tight font-medium tracking-[-0.5px]">{person.name}</h1>
          <p className="text-[13px] text-muted">
            {person.roles.join(' · ')}
            {past > 0 && ` · ${past} trip${past === 1 ? '' : 's'} sailed`}
          </p>
        </div>
      </section>

      <section className="grid gap-3 rounded-[20px] bg-white/85 p-4" aria-label="Your details">
        <h2 className="text-[15px] font-semibold">Your details</h2>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-btn border border-[#d8e1ee] bg-white/75 px-5 text-sm font-medium hover:bg-accent-wash">
            {photo ? 'Change photo' : 'Add a photo'}
            <input type="file" accept="image/*" className="sr-only" onChange={pick} />
          </label>
          {photo && (
            <Button size="large" onClick={() => setPhoto(null)}>
              Remove photo
            </Button>
          )}
        </div>
        <Field label="Phone" hint="The office and the dock use it on the day.">
          <Input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <p className="text-[13px] text-muted">Email: {person.email} — the office changes it.</p>
        {error && <Notice tone="critical">{error}</Notice>}
        <Button size="large" variant="primary" onClick={save} disabled={!dirty}>
          Save
        </Button>
      </section>

      <section className="grid gap-2 rounded-[20px] bg-white/85 p-4" aria-label="Certificates">
        <h2 className="text-[15px] font-semibold">Certificates</h2>
        {person.certificates.map((c) => {
          const status = certificateStatus(c, today)
          return (
            <div key={c.id} className="flex items-center justify-between gap-3 border-t border-line pt-2 text-[13px] first-of-type:border-0 first-of-type:pt-0">
              <span>
                <span className="font-medium">{kindOf(c.kind).label}</span>
                <span className="block text-xs text-muted">
                  {c.number} · {status.label}
                </span>
              </span>
              <StatusBadge status={status.badge} />
            </div>
          )
        })}
        <p className="text-xs text-muted">Renewed one? Send it to the office — they update the roster.</p>
      </section>

      <section className="grid gap-3 rounded-[20px] bg-white/85 p-4" aria-label="Signal and sync">
        <h2 className="text-[15px] font-semibold">Signal and sync</h2>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            Pretend there’s no signal
            <span className="block text-xs text-muted">Try the app as it works out on the water — actions wait, then sync.</span>
          </span>
          <input type="checkbox" role="switch" checked={state.crewDevice.offline} onChange={(e) => setSimulatedOffline(e.target.checked)} className="size-5 accent-accent" />
        </label>
        {queue.length > 0 && (
          <div className="grid gap-2">
            <p className="text-[13px] font-medium">Waiting to sync</p>
            <ul className="grid gap-1 text-[13px] text-ink-soft">
              {queue.map((q) => (
                <li key={q.id}>
                  {ACTION_WORDS[q.kind]} · {q.bookingId} · {formatTime(q.queuedAt, state.workspace.timezone)}
                </li>
              ))}
            </ul>
            <Button size="large" onClick={sync} disabled={!online}>
              {online ? 'Sync now' : 'Syncs when you’re back in signal'}
            </Button>
          </div>
        )}
        {state.crewSyncLog.length > 0 && (
          <div className="grid gap-1">
            <p className="text-[13px] font-medium">Recently synced</p>
            <ul className="grid gap-1 text-[13px]">
              {state.crewSyncLog.slice(0, 6).map((x) => (
                <li key={x.id} className={x.outcome === 'conflict' ? 'text-status-critical-fg' : 'text-ink-soft'}>
                  {ACTION_WORDS[/** @type {keyof typeof ACTION_WORDS} */ (x.kind)]} · {x.bookingId} — {x.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {install && (
        <Button size="large" onClick={() => install.prompt()}>
          Add AquaSync Crew to your home screen
        </Button>
      )}
      <p className="text-center text-xs text-muted">Signed in {state.crewSession ? formatCalendarDate(state.crewSession.signedInAt.slice(0, 10), 'medium') : ''}</p>
      <Button size="large" variant="danger" onClick={signOutCrew}>
        Sign out
      </Button>
    </div>
  )
}
