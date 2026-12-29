import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useDemoRules } from '../../hooks/useDemoRules';
import type { Booking } from '../../types';
import { bookingActions } from '../../utils/bookingRules';
import { formatMoney } from '../../utils/formatMoney';

interface BookingActionsProps {
	booking: Booking;
	onCancel: () => void;
	onRepeatRefund: () => void;
	onDelete: () => void;
}

const BookingActions = ({ booking, onCancel, onRepeatRefund, onDelete }: BookingActionsProps) => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { isDemoManager } = useDemoRules();
	const { canPay, canCancel, canRepeatRefund } = bookingActions(booking, new Date());

	return (
		<div className="actions-card">
			<div className="booking-price">
				<span className="price">{formatMoney(booking.totalPrice)}</span>
			</div>

			{canPay && (
				<button
					type="button"
					className="btn btn-success"
					onClick={() => navigate(`/payment/${booking.id}`)}
				>
					{t('booking.pay')}
				</button>
			)}
			{!isDemoManager && canCancel && (
				<button type="button" className="btn btn-danger" onClick={onCancel}>
					{t('booking.cancelBooking')}
				</button>
			)}
			{!isDemoManager && canRepeatRefund && (
				<button type="button" className="btn btn-secondary" onClick={onRepeatRefund}>
					{t('booking.repeatRefund')}
				</button>
			)}
			{!isDemoManager && !booking.payment && booking.status === 'CANCELED' && (
				<button type="button" className="btn btn-secondary" onClick={onDelete}>
					{t('booking.deleteBooking')} <Trash2 />
				</button>
			)}

			<Link to="/my-bookings" className="btn btn-secondary">
				{t('booking.backToList')}
			</Link>
		</div>
	);
};

export default BookingActions;
