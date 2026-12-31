import { useTranslation } from 'react-i18next';
import type { Booking } from '../../types';
import { paymentState } from '../../utils/bookingRules';
import { formatDay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { localized, mapCity, mapStatus } from '../../utils/translations';
import AccommodationImage from '../AccommodationImage';
import StatusBadge from '../status/StatusBadge';
import BookingGuests from './BookingGuests';
import HeldUntil from './HeldUntil';

const BookingSummary = ({ booking }: { booking: Booking }) => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const status = mapStatus(booking.status, t);
	const payment = paymentState(booking.payment, booking.status);

	return (
		<div className="booking-info-card">
			<AccommodationImage
				src={booking.accommodation?.image}
				alt={t('accommodations.accommodation')}
				className="booking-image"
			/>
			<div className="booking-info-header">
				<h3 className="card-title">
					{localized(booking.accommodation?.name, booking.accommodation?.nameUk, lang) ||
						t('accommodations.accommodation')}
				</h3>
				<p className="card-subtitle">
					{mapCity(booking.accommodation?.city ?? '', t) || '—'},{' '}
					{localized(booking.accommodation?.location, booking.accommodation?.locationUk, lang) ||
						'—'}
				</p>
			</div>

			<div className="booking-details-content">
				<p>
					<strong>{t('booking.checkInDate')}:</strong> {formatDay(booking.checkInDate)}
				</p>
				<p>
					<strong>{t('booking.checkOutDate')}:</strong> {formatDay(booking.checkOutDate)}
				</p>
				<BookingGuests booking={booking} />
				<p>
					<strong>{t('booking.status')}:</strong>{' '}
					<span className={`badge badge-status badge-status-${status.slug}`}>{status.label}</span>
				</p>
				<p>
					<strong>{t('booking.payment')}:</strong>{' '}
					<StatusBadge status={payment} context="payment" />
				</p>
				{payment === 'REFUND_FAILED' && <p>{t('booking.refundFailedText')}</p>}
				<HeldUntil booking={booking} />
				<p className="total-price">
					<strong>{t('booking.totalPrice')}:</strong>{' '}
					<span className="price">{formatMoney(booking.totalPrice)}</span>
				</p>
			</div>
		</div>
	);
};

export default BookingSummary;
