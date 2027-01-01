import { useTranslation } from 'react-i18next';
import type { Booking } from '../../types';
import { type PaymentState, paymentState } from '../../utils/bookingRules';
import HeldUntil from './HeldUntil';

/** As far as we know: a payment can be CANCELED before Stripe tells us about the money. */
const NEVER_PAID: PaymentState[] = ['UNPAID', 'FAILED', 'CANCELED'];

/** What the badges do not say: until when to pay, why a booking is over, what is with the money. */
const BookingNote = ({ booking }: { booking: Booking }) => {
	const { t } = useTranslation();
	const payment = paymentState(booking.payment, booking.status);

	if (payment === 'REFUND_FAILED')
		return <p className="account-muted">{t('booking.refundFailedText')}</p>;
	if (booking.status === 'CANCELED' && NEVER_PAID.includes(payment))
		return <p className="account-muted">{t('booking.neverPaid')}</p>;
	return <HeldUntil booking={booking} className="booking-deadline" />;
};

export default BookingNote;
