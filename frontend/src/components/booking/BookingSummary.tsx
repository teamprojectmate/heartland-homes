import { useTranslation } from 'react-i18next';
import type { Booking } from '../../types';
import { formatDay } from '../../utils/dateCalc';
import { localized, mapCity } from '../../utils/translations';
import AccommodationImage from '../AccommodationImage';

const BookingSummary = ({ booking }: { booking: Booking }) => {
	const { t, i18n } = useTranslation();
	const { accommodation, guests } = booking;
	const address = [
		mapCity(accommodation?.city, t),
		localized(accommodation?.location, accommodation?.locationUk, i18n.language),
	];

	return (
		<div className="booking-summary">
			{/* The name is the heading of the page */}
			<AccommodationImage src={accommodation?.image} alt="" className="booking-summary-image" />
			<dl className="account-card booking-facts">
				<dt>{t('payment.address')}</dt>
				<dd>{address.filter(Boolean).join(', ') || '—'}</dd>
				<dt>{t('booking.checkInDate')}</dt>
				<dd>{formatDay(booking.checkInDate)}</dd>
				<dt>{t('booking.checkOutDate')}</dt>
				<dd>{formatDay(booking.checkOutDate)}</dd>
				{/* Old bookings have no number */}
				{guests && (
					<>
						<dt>{t('booking.guests')}</dt>
						<dd>{guests}</dd>
					</>
				)}
			</dl>
		</div>
	);
};

export default BookingSummary;
