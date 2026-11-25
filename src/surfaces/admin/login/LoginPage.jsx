import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { Field, Input } from '../../../ui/Field'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { cancelStaffSignIn, requestStaffReset, SAMPLE_CODE, signInStaff, STAFF_SAMPLE_PASSWORD, verifyStaffCode } from '../../../api/staffAuth'
import { homeFor } from '../layout/navigation'

/** The key a sample authenticator app would be set up with. */
const SETUP_KEY = 'JBSW Y3DP EHPK 3PXP'

/**
 * Staff login (PRD §11.3 Screen 1): email and password, then the code step —
 * mandatory for the owner, set up here at first sign-in — and a password
 * reset that never says who's on the staff list.
 */
export function LoginPage() {
  const state = useWorkspace()
  const navigate = useNavigate()
  const [step, setStep] = useState(/** @type {'password' | 'code' | 'setup' | 'reset' | 'sent'} */ (state.pendingLogin ? (state.pendingLogin.setup ? 'setup' : 'code') : 'password'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  if (state.session.signedIn !== false) return <Navigate to={homeFor(/** @type {any} */ (state.session.role), state.workspace.modules)} replace />

  const go = (/** @type {string | undefined} */ role) => navigate(homeFor(/** @type {any} */ (role ?? 'Owner admin'), state.workspace.modules), { replace: true })
  /** @param {import('react').FormEvent} e */
  const submitPassword = (e) => {
    e.preventDefault()
    const r = signInStaff({ email, password })
    if (!r.ok) return setError(r.error)
    setError(null)
    setPassword('')
    if (r.next === 'done') return go(r.role)
    setStep(/** @type {'code' | 'setup'} */ (r.next))
  }
  /** @param {import('react').FormEvent} e */
  const submitCode = (e) => {
    e.preventDefault()
    const r = verifyStaffCode(code)
    if (!r.ok) {
      setError(r.error)
      if ('restart' in r && r.restart) setStep('password')
      return
    }
    go(r.role)
  }
  /** @param {import('react').FormEvent} e */
  const submitReset = (e) => {
    e.preventDefault()
    const r = requestStaffReset(email)
    if (!r.ok) return setError(r.error)
    setError(null)
    setStep('sent')
  }
  const back = () => {
    cancelStaffSignIn()
    setCode('')
    setError(null)
    setStep('password')
  }

  return (
    <main className="grid min-h-svh grid-cols-[minmax(0,1fr)_minmax(0,1fr)] bg-page max-[900px]:grid-cols-1">
      <section className="flex flex-col justify-between bg-deep p-12 text-white max-[900px]:hidden" aria-hidden="true">
        <p className="font-display text-[22px] font-medium tracking-[-0.5px]">
          Aqua<span className="text-[#9fc0fb]">Sync</span>
        </p>
        <div>
          <p className="font-display text-[40px] leading-[1.1] font-medium tracking-[-1.2px]">One booking, the whole operation.</p>
          <p className="mt-4 max-w-[420px] text-[15px] leading-relaxed text-white/70">The fleet, the calendar, the day at the dock and the money — for {state.workspace.company}.</p>
        </div>
        <p className="text-xs text-white/50">{state.workspace.letterhead.legalName}</p>
      </section>

      <section className="grid place-items-center px-6 py-12 max-[600px]:px-4">
        <div className="w-full max-w-[420px]">
          <p className="mb-6 font-display text-[22px] font-medium tracking-[-0.5px] min-[901px]:hidden">
            Aqua<span className="text-wordmark">Sync</span>
          </p>
          <div className="rounded-[24px] bg-white/90 p-7 shadow-[0_18px_44px_#1726381a] max-[600px]:p-5">
            {step === 'password' && (
              <form onSubmit={submitPassword} noValidate className="grid gap-4">
                <div>
                  <h1 className="text-xl font-semibold">Sign in</h1>
                  <p className="mt-1 text-sm text-muted">{state.workspace.company} · Operator console</p>
                </div>
                <Field label="Email">
                  <Input type="email" autoComplete="username" value={email} onChange={(e) => (setEmail(e.target.value), setError(null))} />
                </Field>
                <Field label="Password">
                  <Input type="password" autoComplete="current-password" value={password} onChange={(e) => (setPassword(e.target.value), setError(null))} />
                </Field>
                {error && <Notice tone="critical">{error}</Notice>}
                <Button type="submit" variant="primary" size="large">
                  Continue
                </Button>
                <button type="button" className="text-sm font-medium text-accent" onClick={() => (setStep('reset'), setError(null))}>
                  Forgot your password?
                </button>
              </form>
            )}

            {(step === 'code' || step === 'setup') && (
              <form onSubmit={submitCode} noValidate className="grid gap-4">
                <div>
                  <h1 className="text-xl font-semibold">{step === 'setup' ? 'Set up two-step sign-in' : 'Enter your code'}</h1>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    {step === 'setup'
                      ? 'The owner’s account always needs a second step. Add this key to an authenticator app, then enter the 6-digit code it shows.'
                      : 'Open your authenticator app and enter the 6-digit code for AquaSync.'}
                  </p>
                </div>
                {step === 'setup' && (
                  <p className="rounded-[14px] bg-[#f4f7fb] px-4 py-3 text-center font-mono text-[15px] tracking-[2px]" aria-label="Setup key">
                    {SETUP_KEY}
                  </p>
                )}
                <Field label="6-digit code">
                  <Input inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => (setCode(e.target.value), setError(null))} />
                </Field>
                {error && <Notice tone="critical">{error}</Notice>}
                <Button type="submit" variant="primary" size="large">
                  {step === 'setup' ? 'Turn on and sign in' : 'Sign in'}
                </Button>
                <button type="button" className="text-sm font-medium text-accent" onClick={back}>
                  Use a different account
                </button>
              </form>
            )}

            {step === 'reset' && (
              <form onSubmit={submitReset} noValidate className="grid gap-4">
                <h1 className="text-xl font-semibold">Reset your password</h1>
                <Field label="Email">
                  <Input type="email" autoComplete="username" value={email} onChange={(e) => (setEmail(e.target.value), setError(null))} />
                </Field>
                {error && <Notice tone="critical">{error}</Notice>}
                <Button type="submit" variant="primary" size="large">
                  Send a reset link
                </Button>
                <button type="button" className="text-sm font-medium text-accent" onClick={() => (setStep('password'), setError(null))}>
                  Back to sign in
                </button>
              </form>
            )}

            {step === 'sent' && (
              <div className="grid gap-4">
                <h1 className="text-xl font-semibold">Check your email</h1>
                <p className="text-sm leading-relaxed text-ink-soft">If {email.trim()} is on the staff list, a link to set a new password is on its way. It works for an hour.</p>
                <Button size="large" onClick={() => setStep('password')}>
                  Back to sign in
                </Button>
              </div>
            )}
          </div>
          <p className="mt-4 text-center text-xs leading-relaxed text-muted">
            Sample workspace: any staff email — hasnat@kokomoyachts.example, say — with the password “{STAFF_SAMPLE_PASSWORD}”, and the code {SAMPLE_CODE}.
          </p>
        </div>
      </section>
    </main>
  )
}
