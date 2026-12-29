import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useDemoRules } from '../../hooks/useDemoRules';
import type { Booking } from '../../types';
import { formatMoney } from '../../utils/formatMoney';

interface BookingActionsProps {
	booking: Booking;
	onCancel: () => void;
	onDelete: () => void;
}

const BookingActions = ({ booking, onCancel, onDelete }: BookingActionsProps) => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { isDemoManager } = useDemoRules();
	const isPaid = booking.payment?.status === 'PAID';

	return (
		<div className="actions-card">
			<div className="booking-price">
				<span className="price">{formatMoney(booking.totalPrice)}</span>
			</div>

			{!booking.payment && booking.status === 'PENDING' && (
				<button
					type="button"
					className="btn btn-success"
					onClick={() => navigate(`/payment/${booking.id}`)}
				>
					{t('booking.pay')}
				</button>
			)}
			{!isDemoManager && !isPaid && booking.status !== 'CANCELED' && (
				<button type="button" className="btn btn-danger" onClick={onCancel}>
					{t('booking.cancelBooking')}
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
