import type { Booking } from '../../types';
import { paymentState, shownStatus } from '../../utils/bookingRules';
import StatusBadge from '../status/StatusBadge';

const BookingBadges = ({ booking }: { booking: Booking }) => (
	<div className="badge-group">
		<StatusBadge status={shownStatus(booking, new Date())} />
		<StatusBadge status={paymentState(booking.payment, booking.status)} context="payment" />
	</div>
);

export default BookingBadges;
