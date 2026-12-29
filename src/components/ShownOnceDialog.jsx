import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'

/**
 * A key or secret the booking service shows once: copy it now or make another.
 *
 * @param {{ title: string, label: string, value: string, description: string, onClose: () => void, children?: import('react').ReactNode }} props
 */
export function ShownOnceDialog({ title, label, value, description, onClose, children }) {
  const [copied, setCopied] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <Button variant="primary" onClick={onClose}>
          I’ve saved it
        </Button>
      }
    >
      <div className="grid gap-3">
        <code className="block rounded-[14px] bg-deep px-4 py-3.5 font-mono text-[13px] break-all text-white" aria-label={label}>
          {value}
        </code>
        <Button
          className="justify-self-start"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value)
              setCopied(true)
            } catch {
              setCopied(false)
            }
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
        {children}
      </div>
    </Modal>
  )
}
