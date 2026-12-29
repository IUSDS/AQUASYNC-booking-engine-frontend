import { RecordPaymentDialog } from './RecordPaymentDialog'
import { CancelDialog } from './CancelDialog'
import { RebookDialog } from './RebookDialog'
import { PartyDialog } from './PartyDialog'
import { AssignCrewDialog, RecordAcceptanceDialog, WithdrawCrewDialog } from './AssignCrewDialog'
import { NoShowDialog } from './NoShowDialog'
import { QuoteComposerDialog } from './QuoteComposerDialog'
import { ConvertQuoteDialog } from './ConvertQuoteDialog'
import { AnswerRequestDialog } from './AnswerRequestDialog'
import { BookingDetailsDialog, CancelOnlineDialog, CompleteTripDialog, ConfirmBookingDialog, ConvertQuoteOnlineDialog, DepartDialog, PriceLinesDialog } from './OnlineDialogs'
import { PaymentCheckDialog, RecordPaymentOnlineDialog, RefundOnlineDialog, VoidEntryDialog } from './MoneyDialogs'
import { PartyOnlineDialog, RescheduleOnlineDialog } from './RescheduleOnlineDialog'
import { CONNECTED } from '../../../../api/source'

const DIALOGS = {
  payment: CONNECTED ? RecordPaymentOnlineDialog : RecordPaymentDialog,
  cancel: CONNECTED ? CancelOnlineDialog : CancelDialog,
  rebook: CONNECTED ? RescheduleOnlineDialog : RebookDialog,
  party: CONNECTED ? PartyOnlineDialog : PartyDialog,
  crew: AssignCrewDialog,
  accept: RecordAcceptanceDialog,
  release: WithdrawCrewDialog,
  noshow: NoShowDialog,
  quote: QuoteComposerDialog,
  convert: CONNECTED ? ConvertQuoteOnlineDialog : ConvertQuoteDialog,
  request: AnswerRequestDialog,
  // The booking service's own steps: confirming a held booking, its departure and end, its details and price.
  confirm: ConfirmBookingDialog,
  depart: DepartDialog,
  complete: CompleteTripDialog,
  details: BookingDetailsDialog,
  prices: PriceLinesDialog,
  // Its ledger: a refund, a row entered by mistake, and where the payment stands.
  refund: RefundOnlineDialog,
  void: VoidEntryDialog,
  check: PaymentCheckDialog,
}

/**
 * Hosts whichever Booking Detail dialog is open. Each dialog mounts fresh when
 * opened and unmounts when closed, so a half-filled form never reappears on
 * the next booking.
 *
 * @param {import('./types').DialogHostProps} props
 */
export function BookingDialogs({ dialog, ...props }) {
  if (!dialog) return null
  const Dialog = DIALOGS[/** @type {keyof typeof DIALOGS} */ (dialog.kind)]
  if (!Dialog) return null
  return <Dialog {...props} payload={dialog.payload} />
}
