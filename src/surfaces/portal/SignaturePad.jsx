import { useEffect, useRef, useState } from 'react'
import { Button } from '../../ui/Button'

/**
 * A box to sign in — finger, stylus or mouse — that hands back the signature
 * as an image after every stroke, or null once cleared. For anyone who can't
 * draw one, "Sign with my typed name" writes the name in as the signature.
 *
 * @param {{ name: string, onChange: (image: string | null) => void }} props
 */
export function SignaturePad({ name, onChange }) {
  const canvas = useRef(/** @type {HTMLCanvasElement | null} */ (null))
  const drawing = useRef(false)
  const [empty, setEmpty] = useState(true)

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ratio = window.devicePixelRatio || 1
    c.width = c.clientWidth * ratio
    c.height = c.clientHeight * ratio
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#14202f'
  }, [])

  /** @param {import('react').PointerEvent<HTMLCanvasElement>} e */
  const point = (e) => {
    const r = /** @type {HTMLCanvasElement} */ (canvas.current).getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const ctx = () => /** @type {CanvasRenderingContext2D} */ (canvas.current?.getContext('2d'))

  /** @param {import('react').PointerEvent<HTMLCanvasElement>} e */
  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    const [x, y] = point(e)
    ctx().beginPath()
    ctx().moveTo(x, y)
    ctx().lineTo(x + 0.1, y + 0.1)
    ctx().stroke()
  }
  /** @param {import('react').PointerEvent<HTMLCanvasElement>} e */
  const move = (e) => {
    if (!drawing.current) return
    const [x, y] = point(e)
    ctx().lineTo(x, y)
    ctx().stroke()
  }
  const up = () => {
    if (!drawing.current) return
    drawing.current = false
    setEmpty(false)
    onChange(/** @type {HTMLCanvasElement} */ (canvas.current).toDataURL('image/png'))
  }
  const clear = () => {
    const c = /** @type {HTMLCanvasElement} */ (canvas.current)
    ctx().clearRect(0, 0, c.width, c.height)
    setEmpty(true)
    onChange(null)
  }
  const typed = () => {
    clear()
    const c = /** @type {HTMLCanvasElement} */ (canvas.current)
    const g = ctx()
    g.save()
    g.fillStyle = '#14202f'
    g.font = 'italic 34px Georgia, "Times New Roman", serif'
    g.textBaseline = 'middle'
    g.fillText(name.trim(), 20, c.clientHeight / 2, c.clientWidth - 40)
    g.restore()
    setEmpty(false)
    onChange(c.toDataURL('image/png'))
  }

  return (
    <div>
      <div className="relative">
        <canvas
          ref={canvas}
          role="img"
          aria-label="Signature box — draw your signature here"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          className="h-[150px] w-full touch-none rounded-[16px] border-2 border-dashed border-[#c5d1e2] bg-white"
        />
        {empty && <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted">Sign here</span>}
        <span aria-hidden="true" className="pointer-events-none absolute right-6 bottom-8 left-6 border-b border-[#c5d1e2]" />
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="small" onClick={clear} disabled={empty}>
          Clear
        </Button>
        <Button size="small" onClick={typed} disabled={name.trim().length < 2}>
          Sign with my typed name
        </Button>
      </div>
    </div>
  )
}
