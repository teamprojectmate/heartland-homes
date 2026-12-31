import { useTranslation } from 'react-i18next';
import type { Booking } from '../../types';

/** Old bookings have no number, then there is no line. */
const BookingGuests = ({ booking }: { booking: Booking }) => {
	const { t } = useTranslation();
	if (!booking.guests) return null;
	return (
		<p>
			<strong>{t('booking.guests')}:</strong> {booking.guests}
		</p>
	);
};

export default BookingGuests;
