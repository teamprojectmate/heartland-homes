import { Banknote } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Booking } from '../../types';
import { paymentState } from '../../utils/bookingRules';
import { formatDay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { localized, mapCity } from '../../utils/translations';
import StatusBadge from '../status/StatusBadge';

/** What is paid for, and how much. */
const PaymentDetails = ({ booking }: { booking: Booking }) => {
	const { t, i18n } = useTranslation();
	const { accommodation, payment } = booking;
	const lang = i18n.language;

	return (
		<>
			{payment && (
				<div className="payment-status-row">
					<StatusBadge status={paymentState(payment, booking.status)} context="payment" />
				</div>
			)}
			<div className="payment-info">
				<p>
					<strong>{t('payment.accommodation')}:</strong>{' '}
					{localized(accommodation?.name, accommodation?.nameUk, lang) || '—'},{' '}
					{mapCity(accommodation?.city ?? '', t) || '—'}
				</p>
				<p>
					<strong>{t('payment.address')}:</strong>{' '}
					{localized(accommodation?.location, accommodation?.locationUk, lang) || '—'}
				</p>
				<p>
					<strong>{t('payment.dates')}:</strong> {formatDay(booking.checkInDate)} →{' '}
					{formatDay(booking.checkOutDate)}
				</p>
				<p className="payment-amount">
					<Banknote className="icon" /> {formatMoney(booking.totalPrice)}
				</p>
			</div>
		</>
	);
};

export default PaymentDetails;
