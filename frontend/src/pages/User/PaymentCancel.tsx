import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchBookingById } from '../../api/bookings/bookingsService';
import PaymentCard from '../../components/payment/PaymentCard';
import PaymentLoadError from '../../components/payment/PaymentLoadError';
import { useLoadById } from '../../hooks/useLoadById';
import type { Booking } from '../../types';
import { type BookingActions, bookingActions, paymentState } from '../../utils/bookingRules';
import { formatDayAndTime } from '../../utils/dateCalc';

const describe = (
	booking: Booking,
	{ canPay, payUntil }: BookingActions,
	t: TFunction,
): { title: string; text: string } => {
	if (canPay) {
		return {
			title: t('payment.notFinishedTitle'),
			text: payUntil
				? t('payment.heldUntil', { time: formatDayAndTime(payUntil) })
				: t('payment.payLater'),
		};
	}
	if (paymentState(booking.payment, booking.status) === 'PAID') {
		return { title: t('payment.successTitle'), text: t('payment.paidDescription') };
	}
	const isCanceled = booking.status === 'CANCELED';
	return {
		title: t('payment.title'),
		text: isCanceled ? t('payment.bookingCanceled') : t('payment.cannotPay'),
	};
};

/** The guest came back from Stripe without paying. Opening this page changes nothing. */
const PaymentCancel = () => {
	const { t } = useTranslation();
	const [searchParams] = useSearchParams();
	const bookingId = searchParams.get('bookingId') ?? undefined;
	const { data: booking, loading, error, load } = useLoadById(fetchBookingById, bookingId);

	if (loading)
		return (
			<div className="payment-page">
				<p className="text-center">{t('common.loading')}</p>
			</div>
		);
	if (error || !booking)
		return <PaymentLoadError error={error} onRetry={bookingId ? load : undefined} />;

	const actions = bookingActions(booking, new Date());
	const { title, text } = describe(booking, actions, t);
	return (
		<PaymentCard title={title}>
			<p className="payment-subtitle">{text}</p>
			{actions.canPay && (
				<Link to={`/payment/${booking.id}`} className="payment-button">
					{t('booking.pay')}
				</Link>
			)}
			<Link to="/my-bookings" className="btn btn-secondary">
				{t('payment.backToBookings')}
			</Link>
		</PaymentCard>
	);
};

export default PaymentCancel;
