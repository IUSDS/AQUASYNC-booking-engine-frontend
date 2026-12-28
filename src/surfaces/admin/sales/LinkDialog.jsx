import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Field, Input } from '../../../ui/Field'
import { useCopy } from '../online/components/useCopy'
import { proposalLink } from '../../../domain/sales'

/**
 * A proposal's private link, and the ways to pass it on. The booking service
 * keeps only a hash of it, so it's shown here and nowhere again — another can
 * always be made. Nothing is sent from here: the message opens in the staff
 * member's own mail or texting app.
 *
 * @param {{ e: import('../../../domain/sales').Enquiry, token: string, title: string, onClose: () => void }} props
 */
export function LinkDialog({ e, token, title, onClose }) {
  const copy = useCopy()
  const link = proposalLink(token)
  const first = e.full_name.split(' ')[0]
  const words = `Hi ${first},\n\nHere are the yachts I picked out for you. You can compare them and approve one on this page:\n${link}\n\nAny questions, just reply.`
  return (
    <Modal open onClose={onClose} title={title} description={`Send this to ${first} yourself. Anyone with the link can read the proposal.`} footer={<Button onClick={onClose}>Close</Button>}>
      <div className="grid gap-4">
        <Field label="Private link">
          <Input readOnly value={link} onFocus={(event) => event.target.select()} />
        </Field>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="primary" onClick={() => copy(link, 'Link copied')}>
            <Icon name="copy" size={15} />
            Copy link
          </Button>
          {e.email && (
            <Button as="a" href={`mailto:${e.email}?subject=${encodeURIComponent('Your yacht proposal')}&body=${encodeURIComponent(words)}`}>
              Write email
            </Button>
          )}
          {e.phone && (
            <Button as="a" href={`sms:${e.phone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(words)}`}>
              Write text
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
