import { useTranslation } from 'react-i18next';
import type { Booking } from '../types';
import StatusBadge from './status/StatusBadge';

const BookingStatusBlock = ({ booking }: { booking: Booking }) => {
	const { t } = useTranslation();

	return (
		<div className="booking-status-block">
			<p>
				<strong>{t('booking.bookingStatus')}:</strong>{' '}
				<StatusBadge status={booking.status} context="booking" />
			</p>

			<p>
				<strong>{t('booking.payment')}:</strong>{' '}
				{booking.payment?.status ? (
					<StatusBadge status={booking.payment.status} context="payment" />
				) : (
					<span className="badge badge-status badge-status-unknown">—</span>
				)}
			</p>
		</div>
	);
};

export default BookingStatusBlock;
