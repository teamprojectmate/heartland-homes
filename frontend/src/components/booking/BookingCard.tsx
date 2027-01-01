import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useListState } from '../../hooks/useListPath';
import type { Booking } from '../../types';
import { bookingActions } from '../../utils/bookingRules';
import { formatStay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { localized, mapCity } from '../../utils/translations';
import AccommodationImage from '../AccommodationImage';
import BookingBadges from './BookingBadges';
import BookingNote from './BookingNote';

/** A booking in the list of a guest. To cancel it, the guest opens its page. */
const BookingCard = ({ booking }: { booking: Booking }) => {
	const { t, i18n } = useTranslation();
	const listState = useListState();
	const { id, accommodation, checkInDate, checkOutDate, guests, status } = booking;
	const { canPay } = bookingActions(booking, new Date());
	const titleId = `booking-${id}`;

	return (
		<div className={`account-card booking-card ${status === 'CANCELED' ? 'canceled' : ''}`.trim()}>
			{/* The name stands next to the picture */}
			<AccommodationImage src={accommodation?.image} alt="" className="booking-card-image" />

			<div className="booking-card-content">
				<h2 id={titleId}>
					{localized(accommodation?.name, accommodation?.nameUk, i18n.language) ||
						t('accommodations.noName')}
				</h2>
				<p className="account-muted">
					{mapCity(accommodation?.city, t) || t('booking.unknownCity')}
				</p>
				<p>
					{formatStay(checkInDate, checkOutDate)}
					{/* Glued to the second day: a line never starts with the dot */}
					{guests && `\u00a0·\u00a0${t('booking.guests')}:\u00a0${guests}`}
				</p>
				<BookingBadges booking={booking} />
				<BookingNote booking={booking} />
			</div>

			<div className="booking-card-actions">
				<p className="account-price">{formatMoney(booking.totalPrice)}</p>
				{canPay && (
					<Link to={`/payment/${id}`} className="btn btn-primary" aria-describedby={titleId}>
						{t('booking.pay')}
					</Link>
				)}
				<Link
					to={`/my-bookings/${id}`}
					state={listState}
					className="btn btn-outline"
					aria-describedby={titleId}
				>
					{t('common.details')}
				</Link>
			</div>
		</div>
	);
};

export default BookingCard;
