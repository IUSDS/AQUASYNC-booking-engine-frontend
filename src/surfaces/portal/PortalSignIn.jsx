import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useClock } from '../../hooks/useClock'
import { linkStatus } from '../../domain/portal'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { Field, Input } from '../../ui/Field'
import { LINK_MINUTES, openSignInLink, requestSignInLink } from '../../api/portal'
import { formatTime } from '../../domain/time'
import { BrandMark } from './PortalLayout'
import { brandStyle, usePortal } from './usePortal'

/**
 * The page around sign-in: the operator's brand, one card.
 *
 * @param {{ children: import('react').ReactNode }} props
 */
function SignInShell({ children }) {
  const { state } = usePortal()
  return (
    <main className="grid min-h-svh place-items-center bg-[#f4f7fb] px-4 py-10 text-ink" style={brandStyle(state.workspace.branding)}>
      <div className="w-full max-w-[440px]">
        <div className="flex justify-center">
          <BrandMark branding={state.workspace.branding} company={state.workspace.company} />
        </div>
        <div className="mt-6 rounded-[24px] border border-white bg-white p-7 shadow-[0_14px_36px_#17263812] max-[600px]:p-5">{children}</div>
      </div>
    </main>
  )
}

/**
 * Magic-link sign-in (Screen 1): email, then "check your inbox". No
 * password, and the same answer whether or not the email has booked.
 */
export function PortalSignInPage() {
  const { state, customer } = usePortal()
  const location = useLocation()
  const start = /** @type {{ sent?: string } | null} */ (location.state)?.sent ?? ''
  const [email, setEmail] = useState(start)
  const [sent, setSent] = useState(start ? start.trim().toLowerCase() : '')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  if (customer) return <Navigate to="/my-trips" replace />

  /** @param {import('react').FormEvent} [e] */
  const send = (e) => {
    e?.preventDefault()
    const r = requestSignInLink(email)
    if (!r.ok) return setError(r.error)
    setError(null)
    setSent(email.trim().toLowerCase())
  }
  const inbox = state.mailbox.filter((m) => m.to === sent && m.link)

  return (
    <SignInShell>
      {sent ? (
        <div className="grid gap-4">
          <h1 className="font-display text-[24px] font-medium tracking-[-0.5px]">Check your inbox</h1>
          <p className="text-sm leading-relaxed text-ink-soft">
            If <span className="font-medium text-ink">{sent}</span> has booked with us, a sign-in link is on its way. It works once, for the next {LINK_MINUTES} minutes.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => send()}>Send another link</Button>
            <Button onClick={() => (setSent(''), setError(null))}>Use a different email</Button>
          </div>
          <section aria-label="Sample inbox" className="mt-2 rounded-[16px] border border-dashed border-line bg-[#f7f9fc] p-4">
            <p className="text-xs font-semibold tracking-[1px] text-muted uppercase">Sample inbox · {sent}</p>
            <p className="mt-1 text-xs text-muted">The sample workspace sends no email — what would have arrived shows here.</p>
            {inbox.length ? (
              <ul className="mt-3 grid gap-2">
                {inbox.slice(0, 3).map((m) => (
                  <li key={m.id} className="rounded-[12px] bg-white p-3 text-[13px]">
                    <p className="font-medium">{m.subject}</p>
                    <p className="mt-0.5 text-ink-soft">{m.text}</p>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <span className="text-xs text-muted">{formatTime(m.at, state.workspace.timezone)}</span>
                      <Button as={Link} to={/** @type {string} */ (m.link)} size="small" variant="primary">
                        Sign in to My Trips
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[13px] text-ink-soft">Nothing arrived at this address.</p>
            )}
          </section>
        </div>
      ) : (
        <form className="grid gap-4" onSubmit={send} noValidate>
          <div>
            <h1 className="font-display text-[24px] font-medium tracking-[-0.5px]">Sign in to My Trips</h1>
            <p className="mt-1 text-sm text-ink-soft">Your trips, payments and documents. We’ll email you a link — there’s no password.</p>
          </div>
          <Field label="Email">
            <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {error && <Notice tone="critical">{error}</Notice>}
          <Button type="submit" variant="primary" size="large">
            Email me a sign-in link
          </Button>
          <p className="text-center text-xs text-muted">Sample workspace: try charlotte.williams@example.com.</p>
        </form>
      )}
    </SignInShell>
  )
}

/**
 * Where the emailed link lands: in, or — for a link that's expired or been
 * used — why not, and a new one in one tap.
 */
export function PortalLinkPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { state } = usePortal()
  const now = useClock(15000)
  const status = linkStatus(state, token, now)
  const usable = status.ok && !status.signedIn

  // A good link signs you in; the store then says you're in, and this page moves on.
  useEffect(() => {
    if (usable) openSignInLink(token)
  }, [usable, token])

  if (status.ok) return status.signedIn ? <Navigate to="/my-trips" replace /> : <SignInShell>Signing you in…</SignInShell>
  const failure = status
  const resend = () => {
    const r = requestSignInLink(failure.email)
    if (r.ok) navigate('/my-trips/sign-in', { replace: true, state: { sent: failure.email } })
  }
  return (
    <SignInShell>
      <div className="grid gap-4">
        <h1 className="font-display text-[24px] font-medium tracking-[-0.5px]">
          {failure.reason === 'expired' ? 'This link has expired' : failure.reason === 'used' ? 'This link has been used' : 'This link doesn’t work'}
        </h1>
        <p className="text-sm leading-relaxed text-ink-soft">{failure.error}</p>
        {failure.email ? (
          <Button variant="primary" size="large" onClick={resend}>
            Email a new link to {failure.email}
          </Button>
        ) : (
          <Button as={Link} to="/my-trips/sign-in" variant="primary" size="large">
            Get a new link
          </Button>
        )}
      </div>
    </SignInShell>
  )
}
