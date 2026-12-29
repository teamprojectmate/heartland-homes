import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import PaymentCard from '../../components/payment/PaymentCard';
import PaymentDetails from '../../components/payment/PaymentDetails';
import PaymentLoadError from '../../components/payment/PaymentLoadError';
import { usePaymentResult } from '../../hooks/usePaymentResult';
import type { Booking } from '../../types';
import { paymentState } from '../../utils/bookingRules';

const describe = ({ payment, status }: Booking, t: TFunction): { title: string; text: string } => {
	switch (paymentState(payment, status)) {
		case 'PAID':
			return { title: t('payment.successTitle'), text: t('payment.successText') };
		case 'WAITING_FOR_REFUND':
			return { title: t('payment.canceledTitle'), text: t('payment.refundOnTheWay') };
		case 'REFUNDED':
			return { title: t('payment.canceledTitle'), text: t('payment.refundDone') };
		case 'REFUND_FAILED':
			return { title: t('payment.canceledTitle'), text: t('booking.refundFailedText') };
		default:
			return { title: t('payment.notFinishedTitle'), text: t('payment.notFinishedText') };
	}
};

/** Stripe sends the guest here, but anybody can type this address: only the server knows the truth. */
const PaymentSuccess = () => {
	const { t } = useTranslation();
	const [searchParams] = useSearchParams();
	const { result, askAgain } = usePaymentResult(Number(searchParams.get('bookingId')));

	if (result.kind === 'refused') return <PaymentLoadError error={result.error} />;

	if (result.kind === 'known') {
		const { title, text } = describe(result.booking, t);
		const isPaid = paymentState(result.booking.payment, result.booking.status) === 'PAID';
		return (
			<PaymentCard title={title} tone={isPaid ? 'success' : undefined}>
				<p className="payment-subtitle" role="status">
					{text}
				</p>
				<PaymentDetails booking={result.booking} />
				<Link to="/my-payments" className="payment-button">
					{t('payment.backToPayments')}
				</Link>
			</PaymentCard>
		);
	}

	const isLate = result.kind === 'late';
	return (
		<PaymentCard title={isLate ? t('payment.lateTitle') : t('payment.checkingTitle')}>
			<p className="payment-subtitle" role="status">
				{isLate ? t('payment.lateText') : t('payment.checkingText')}
			</p>
			{isLate && (
				<button type="button" className="payment-button" onClick={askAgain}>
					{t('payment.checkAgain')}
				</button>
			)}
			<Link to="/my-payments" className="btn btn-secondary">
				{t('payment.backToPayments')}
			</Link>
		</PaymentCard>
	);
};

export default PaymentSuccess;
