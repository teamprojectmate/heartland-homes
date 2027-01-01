import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useListState } from '../../hooks/useListPath';
import type { Payment } from '../../types';
import { bookingActions, paymentState } from '../../utils/bookingRules';
import { formatStay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { localized } from '../../utils/translations';
import StatusBadge from '../status/StatusBadge';

const PaymentRow = ({ payment }: { payment: Payment }) => {
	const { t, i18n } = useTranslation();
	const listState = useListState();
	const { id, booking, bookingId } = payment;
	const listing = booking?.accommodation;
	const canPay = booking && bookingActions({ ...booking, payment }, new Date()).canPay;
	const titleId = `payment-${id}`;

	return (
		<div className="account-card payment-row">
			<div>
				<h2 id={titleId}>
					{localized(listing?.name, listing?.nameUk, i18n.language) || t('accommodations.noName')}
				</h2>
				<p className="account-muted">
					{t('payment.paymentId', { id })}
					{booking && ` · ${formatStay(booking.checkInDate, booking.checkOutDate)}`}
				</p>
			</div>
			<p className="account-price">{formatMoney(payment.amount)}</p>
			<div className="payment-row-status">
				<StatusBadge status={paymentState(payment, booking?.status)} context="payment" />
			</div>
			{canPay ? (
				<Link to={`/payment/${bookingId}`} className="btn btn-primary" aria-describedby={titleId}>
					{t('booking.pay')}
				</Link>
			) : (
				<Link
					to={`/my-bookings/${bookingId}`}
					state={listState}
					className="btn btn-outline"
					aria-describedby={titleId}
				>
					{t('common.details')}
				</Link>
			)}
		</div>
	);
};

export default PaymentRow;
