import { useTranslation } from 'react-i18next';
import type { Booking } from '../types';
import { paymentState, shownStatus } from '../utils/bookingRules';
import StatusBadge from './status/StatusBadge';

const BookingStatusBlock = ({ booking }: { booking: Booking }) => {
	const { t } = useTranslation();

	return (
		<div className="booking-status-block">
			<p>
				<strong>{t('booking.bookingStatus')}:</strong>{' '}
				<StatusBadge status={shownStatus(booking, new Date())} />
			</p>

			<p>
				<strong>{t('booking.payment')}:</strong>{' '}
				<StatusBadge status={paymentState(booking.payment, booking.status)} context="payment" />
			</p>
		</div>
	);
};

export default BookingStatusBlock;
