import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { Booking } from '../../types';
import { bookingActions } from '../../utils/bookingRules';
import { formatDay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { localized, mapCity } from '../../utils/translations';
import AccommodationImage from '../AccommodationImage';
import BookingStatusBlock from '../BookingStatusBlock';
import StatusSelect from '../selects/StatusSelect';
import BookingGuests from './BookingGuests';
import HeldUntil from './HeldUntil';

import '../../styles/components/booking/_booking-card.scss';

type BookingCardProps = {
	booking: Booking;
	onCancel?: (booking: Booking) => void;
	onPay?: (id: number) => void;
	onStatusChange?: (booking: Booking, status: string) => void;
	onDelete?: (id: number) => void;
	showAdminControls?: boolean;
};

const BookingCard = ({
	booking,
	onCancel,
	onPay,
	onStatusChange,
	onDelete,
	showAdminControls = false,
}: BookingCardProps) => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;

	const { canPay, canCancel } = bookingActions(booking, new Date());

	return (
		<div className="booking-card">
			<div className="booking-card-image-wrapper">
				<AccommodationImage
					src={booking.accommodation?.image}
					alt={
						localized(booking.accommodation?.name, booking.accommodation?.nameUk, lang) ||
						t('accommodations.imageAlt')
					}
					className="booking-card-image"
				/>
			</div>

			<div className="booking-card-content">
				<div className="booking-card-header">
					<h4 className="booking-card-title">
						{localized(booking.accommodation?.name, booking.accommodation?.nameUk, lang) ||
							t('accommodations.noName')}
					</h4>
					<p className="booking-card-location">
						{mapCity(booking.accommodation?.city ?? '', t) || t('booking.unknownCity')}
					</p>
				</div>

				<div className="booking-card-info">
					<p>
						<strong>{t('booking.checkInDate')}:</strong> {formatDay(booking.checkInDate)}
					</p>
					<p>
						<strong>{t('booking.checkOutDate')}:</strong> {formatDay(booking.checkOutDate)}
					</p>

					<BookingGuests booking={booking} />
					<BookingStatusBlock booking={booking} />
					<HeldUntil booking={booking} />

					{showAdminControls && booking.user && (
						<p>
							<strong>{t('booking.user')}:</strong> {booking.user.firstName} {booking.user.lastName}{' '}
							({booking.user.email})
						</p>
					)}
				</div>

				<p className="booking-card-price">
					<strong>{formatMoney(booking.totalPrice)}</strong>
				</p>

				<div className="booking-card-actions">
					{!showAdminControls && (
						<>
							<Link to={`/my-bookings/${booking.id}`} className="btn btn-primary">
								{t('common.details')}
							</Link>
							{canPay && (
								<button
									type="button"
									className="btn btn-warning"
									onClick={() => onPay?.(booking.id)}
								>
									{t('booking.pay')}
								</button>
							)}
							{onCancel && canCancel && (
								<button type="button" className="btn btn-danger" onClick={() => onCancel(booking)}>
									{t('booking.cancelBooking')}
								</button>
							)}
						</>
					)}

					{showAdminControls && (
						<>
							<StatusSelect
								value={booking.status}
								onChange={(newStatus) => onStatusChange?.(booking, newStatus)}
							/>
							<button
								type="button"
								className="btn-icon btn-danger"
								onClick={() => onDelete?.(booking.id)}
								title={t('admin.deleteBooking')}
							>
								<Trash2 />
							</button>
						</>
					)}
				</div>
			</div>
		</div>
	);
};

export default BookingCard;
