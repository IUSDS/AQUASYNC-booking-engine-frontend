import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Modal } from '../../../ui/Modal'
import { Notice } from '../../../ui/Notice'
import { StatusBadge } from '../../../components/StatusBadge'
import { dockState, lookupParty } from '../../../domain/daySheet'
import { contactOf, lookup } from '../../../domain/bookings'
import { formatDateTime, localDate } from '../../../domain/time'

/** The browser's QR reader, where there is one (Chrome on Android and ChromeOS). */
const CAN_SCAN = typeof window !== 'undefined' && 'BarcodeDetector' in window

/**
 * Find a party (PRD §11.3 Screen 28 "QR scan or manual lookup"): the QR code
 * from the confirmation email, a booking reference, a guest's name or the
 * last four digits of the lead guest's phone. A handheld scanner types into
 * the box and presses Enter, so it works on any tablet; the camera button
 * appears where the browser can read QR codes itself.
 *
 * One match today goes straight to check-in.
 *
 * @param {{
 *   state: import('../../../api/store').WorkspaceState,
 *   date: string,
 *   onShowDay: (date: string) => void,
 * }} props
 */
export function PartyLookup({ state, date, onShowDay }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(/** @type {string[] | null} */ (null))
  const [scanning, setScanning] = useState(false)
  const today = state.workspace.today

  /** @param {string} text */
  const find = (text) => {
    const found = lookupParty(state, text, date)
    const only = found.length === 1 ? found[0] : null
    if (only && only.status === 'confirmed' && localDate(only.starts_at, only.timezone) === today) {
      navigate(`/day-sheet/check-in/${only.id}`)
      return
    }
    setResults(found.map((b) => b.id))
  }

  const l = lookup(state)
  const shown = (results ?? []).map((id) => l.bookings.get(id)).filter((b) => b !== undefined)

  return (
    <div className="relative min-w-[300px] flex-1 max-[600px]:min-w-0 max-[600px]:basis-full">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          find(query)
        }}
        className="flex gap-2"
      >
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Find a party</span>
          <Icon name="person" size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setResults(null)
            }}
            onKeyDown={(e) => e.key === 'Escape' && setResults(null)}
            placeholder="Scan the QR code, or type a reference, name or phone"
            autoComplete="off"
            enterKeyHint="search"
            className="h-[52px] w-full rounded-btn border border-field-line bg-white/90 pr-4 pl-11 text-sm text-ink placeholder:text-muted focus:border-accent focus:ring-3 focus:ring-accent/15 focus:outline-none"
          />
        </label>
        <Button type="submit" size="large" className="h-[52px]">
          Find
        </Button>
        {CAN_SCAN && (
          <Button size="large" className="h-[52px]" onClick={() => setScanning(true)}>
            <Icon name="image" size={16} />
            Scan
          </Button>
        )}
      </form>

      {results && (
        <div className="dock-surface absolute inset-x-0 top-[calc(100%+8px)] z-20 overflow-clip rounded-[20px] border border-line bg-white shadow-[0_18px_40px_#17263826]" aria-live="polite">
          {shown.length ? (
            <ul aria-label="Matching parties">
              {shown.map((b) => {
                const day = localDate(b.starts_at, b.timezone)
                const customer = contactOf(b, state)
                return (
                  <li key={b.id} className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 first:border-t-0">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">
                        {customer?.name ?? b.id} <span className="font-normal text-muted">· {b.id}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {formatDateTime(b.starts_at, b.timezone)} · {l.yachts.get(b.yachtId)?.name} · {b.guests.length} guests
                      </p>
                    </div>
                    <StatusBadge status={dockState(state, b).label} />
                    {(b.status === 'confirmed' || b.status === 'checked_in') && day === today ? (
                      <Button as={Link} to={`/day-sheet/check-in/${b.id}`} variant="primary" size="large">
                        {b.status === 'confirmed' ? 'Check in' : 'Check-in details'}
                      </Button>
                    ) : day !== date ? (
                      <Button
                        size="large"
                        onClick={() => {
                          setResults(null)
                          onShowDay(day)
                        }}
                      >
                        Show that day
                      </Button>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="px-4 py-3.5 text-sm text-muted">
              Nobody matches “{query.trim()}”. Try the booking reference from their email (AQ-…), a surname, or the last four digits of their phone.
            </p>
          )}
        </div>
      )}

      {scanning && (
        <ScanDialog
          onClose={() => setScanning(false)}
          onCode={(code) => {
            setScanning(false)
            setQuery(code)
            find(code)
          }}
        />
      )}
    </div>
  )
}

/**
 * The camera, reading for a QR code. Nothing is recorded or kept — each frame
 * is looked at and dropped, and the camera stops when the dialog closes.
 *
 * @param {{ onClose: () => void, onCode: (code: string) => void }} props
 */
function ScanDialog({ onClose, onCode }) {
  const video = useRef(/** @type {HTMLVideoElement | null} */ (null))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const found = useRef(onCode)
  useEffect(() => {
    found.current = onCode
  })

  useEffect(() => {
    /** @type {MediaStream | null} */
    let stream = null
    /** @type {ReturnType<typeof setInterval> | undefined} */
    let timer
    let stopped = false
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stopped || !video.current) return
        video.current.srcObject = stream
        await video.current.play()
        // BarcodeDetector isn't in every DOM typing yet.
        const detector = new (/** @type {any} */ (window).BarcodeDetector)({ formats: ['qr_code'] })
        timer = setInterval(async () => {
          if (!video.current || video.current.readyState < 2) return
          const codes = await detector.detect(video.current).catch(() => [])
          if (codes[0]?.rawValue) {
            clearInterval(timer)
            found.current(codes[0].rawValue)
          }
        }, 250)
      } catch {
        setError('The camera isn’t available — allow camera access for this site, or type the reference instead.')
      }
    }
    start()
    return () => {
      stopped = true
      clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  return (
    <Modal open onClose={onClose} title="Scan the check-in code" description="Hold the QR code from the guest’s confirmation email inside the frame." footer={<Button onClick={onClose}>Cancel</Button>}>
      {error ? (
        <Notice tone="warning">{error}</Notice>
      ) : (
        <video ref={video} muted playsInline className="aspect-[4/3] w-full rounded-[18px] bg-deep object-cover" aria-label="Camera view" />
      )}
    </Modal>
  )
}
