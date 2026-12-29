import { useTranslation } from 'react-i18next';
import type { Booking } from '../../types';
import { bookingActions } from '../../utils/bookingRules';
import { formatDayAndTime } from '../../utils/dateCalc';

/** Until when the dates wait for the payment. Shows nothing for a booking without such a limit. */
const HeldUntil = ({ booking, className }: { booking: Booking; className?: string }) => {
	const { t } = useTranslation();
	const { canPay, payUntil } = bookingActions(booking, new Date());

	if (!canPay || !payUntil) return null;
	return (
		<p className={className}>{t('payment.heldUntil', { time: formatDayAndTime(payUntil) })}</p>
	);
};

export default HeldUntil;
