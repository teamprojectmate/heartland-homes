import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useDemoRules } from '../../hooks/useDemoRules';
import type { Booking } from '../../types';
import { toDayKey } from '../../utils/bookingDates';
import { bookingActions } from '../../utils/bookingRules';
import { formatMoney } from '../../utils/formatMoney';
import CancellationRule from '../CancellationRule';
import BookingNote from './BookingNote';

interface BookingActionsProps {
	booking: Booking;
	/** The answer to the last press is on its way */
	isSaving: boolean;
	onCancel: () => void;
	onRepeatRefund: () => void;
	onDelete: () => void;
}

const BookingActions = ({
	booking,
	isSaving,
	onCancel,
	onRepeatRefund,
	onDelete,
}: BookingActionsProps) => {
	const { t } = useTranslation();
	const { isDemoManager } = useDemoRules();
	const { canPay, ...allowed } = bookingActions(booking, new Date());
	const canCancel = !isDemoManager && allowed.canCancel;
	const canRepeatRefund = !isDemoManager && allowed.canRepeatRefund;
	const canDelete = !isDemoManager && !booking.payment && booking.status === 'CANCELED';
	const { accommodation } = booking;

	return (
		<div className="account-card booking-side">
			<p className="account-price">{formatMoney(booking.totalPrice)}</p>
			<BookingNote booking={booking} />

			{canPay && (
				<Link to={`/payment/${booking.id}`} className="btn btn-primary">
					{t('booking.pay')}
				</Link>
			)}
			{canRepeatRefund && (
				<>
					<p className="account-muted">{t('booking.repeatRefundWhy')}</p>
					<button
						type="button"
						className="btn btn-outline"
						disabled={isSaving}
						onClick={onRepeatRefund}
					>
						{t('booking.repeatRefund')}
					</button>
				</>
			)}
			{/* Other listings have no page for a guest */}
			{accommodation?.status === 'PERMITTED' && (
				<Link to={`/accommodations/${accommodation.id}`} className="btn btn-outline">
					{t('booking.listingPage')}
				</Link>
			)}
			{canCancel && (
				<>
					<CancellationRule checkIn={toDayKey(booking.checkInDate)} />
					{booking.payment?.status === 'PAID' && (
						<p className="account-muted">{t('booking.moneyBack')}</p>
					)}
					<button
						type="button"
						className="btn btn-danger-outline"
						disabled={isSaving}
						onClick={onCancel}
					>
						{t('booking.cancelYes')}
					</button>
				</>
			)}
			{canDelete && (
				<button type="button" className="btn btn-outline" disabled={isSaving} onClick={onDelete}>
					{t('booking.deleteBooking')}
				</button>
			)}
		</div>
	);
};

export default BookingActions;
