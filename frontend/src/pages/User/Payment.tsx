import { CreditCard } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { fetchBookingById } from '../../api/bookings/bookingsService';
import HeldUntil from '../../components/booking/HeldUntil';
import PaymentCard from '../../components/payment/PaymentCard';
import PaymentDetails from '../../components/payment/PaymentDetails';
import PaymentLoadError from '../../components/payment/PaymentLoadError';
import { useLoadById, useOpenId } from '../../hooks/useLoadById';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { clearPaymentsError, createPayment } from '../../store/slices/paymentsSlice';
import { bookingActions, paymentState } from '../../utils/bookingRules';

const Payment = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const { bookingId } = useParams();
	const isOpening = useAppSelector((s) => s.payments.createStatus) === 'loading';

	// The booking already includes its accommodation and payment — no extra requests needed
	const { data: booking, loading, error, load } = useLoadById(fetchBookingById, bookingId);
	const openIdRef = useOpenId(bookingId);

	useEffect(() => {
		dispatch(clearPaymentsError());
	}, [dispatch]);

	// Always asks the server: only it knows whether the saved page is still open
	const handlePay = async () => {
		const result = await dispatch(
			createPayment({ bookingId: Number(bookingId), paymentType: 'PAYMENT' }),
		);
		// The visitor may have opened another booking while the server was waking up
		if (openIdRef.current !== bookingId) return;
		if (createPayment.fulfilled.match(result)) window.location.href = result.payload;
		// The booking may be paid or canceled by now
		else load();
	};

	if (loading)
		return (
			<div className="payment-page">
				<p className="text-center">{t('common.loading')}</p>
			</div>
		);
	if (error || !booking) return <PaymentLoadError error={error} onRetry={load} />;

	const isPaid = paymentState(booking.payment, booking.status) === 'PAID';
	const { canPay } = bookingActions(booking, new Date());

	return (
		<PaymentCard title={isPaid ? t('payment.successTitle') : t('payment.title')}>
			{isPaid && <p className="payment-subtitle">{t('payment.paidDescription')}</p>}
			{canPay && <p className="payment-subtitle">{t('payment.subtitle')}</p>}
			<PaymentDetails booking={booking} />
			<HeldUntil booking={booking} className="payment-subtitle" />

			{isPaid && (
				<Link to="/my-payments" className="payment-button">
					{t('payment.backToPayments')}
				</Link>
			)}
			{!isPaid && !canPay && (
				<>
					<p className="payment-subtitle">
						{booking.status === 'CANCELED' ? t('payment.bookingCanceled') : t('payment.cannotPay')}
					</p>
					<Link to="/my-bookings" className="btn btn-secondary">
						{t('payment.backToBookings')}
					</Link>
				</>
			)}
			{canPay && (
				<button type="button" className="payment-button" onClick={handlePay} disabled={isOpening}>
					<CreditCard />
					{isOpening ? t('common.processing') : t('payment.payNow')}
				</button>
			)}

			<div className="payment-systems">
				<span className="powered">Powered by</span>
				<img src="/assets/stripe.svg" alt="Stripe" className="system-logo stripe" />
				<div className="cards">
					<img src="/assets/visa.svg" alt="Visa" className="system-logo" />
					<img src="/assets/mastercard.svg" alt="Mastercard" className="system-logo" />
					<img src="/assets/applepay.svg" alt="Apple Pay" className="system-logo" />
				</div>
			</div>
		</PaymentCard>
	);
};

export default Payment;
