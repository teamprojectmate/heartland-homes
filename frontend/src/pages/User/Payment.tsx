import { Banknote, CreditCard } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { fetchBookingById } from '../../api/bookings/bookingsService';
import ErrorState from '../../components/ErrorState';
import StatusBadge from '../../components/status/StatusBadge';
import { useLoadById, useOpenId } from '../../hooks/useLoadById';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { clearPaymentsError, createPayment } from '../../store/slices/paymentsSlice';
import { getApiErrorMessage } from '../../utils/accommodationPayload';
import { bookingActions, paymentState } from '../../utils/bookingRules';
import { formatDay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { localized, mapCity } from '../../utils/translations';
import '../../styles/components/payment/_payment-checkout.scss';

/** Leaves for the Stripe page; false when the address is not a safe one. */
const openCheckout = (sessionUrl: string | null | undefined): boolean => {
	if (!sessionUrl) return false;
	try {
		if (new URL(sessionUrl).protocol !== 'https:') return false;
	} catch {
		return false;
	}
	window.location.href = sessionUrl;
	return true;
};

const Payment = () => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const dispatch = useAppDispatch();
	const { bookingId } = useParams();

	const createStatus = useAppSelector((s) => s.payments.createStatus);

	// The booking already includes its accommodation and payment — no extra requests needed
	const { data: booking, loading, error, load } = useLoadById(fetchBookingById, bookingId);
	const openIdRef = useOpenId(bookingId);

	useEffect(() => {
		dispatch(clearPaymentsError());
	}, [dispatch]);

	const existingPayment = booking?.payment ?? null;
	// A canceled payment is replaced by a new one, which may have another sum
	const isReplaced = existingPayment?.status === 'CANCELED';
	const amount = booking?.totalPrice ?? (isReplaced ? null : existingPayment?.amount);

	const handlePay = async () => {
		// Reuse the Stripe session only while the payment is still pending; a canceled/failed one is recreated
		if (existingPayment?.status === 'PENDING' && openCheckout(existingPayment.sessionUrl)) return;

		const result = await dispatch(
			createPayment({ bookingId: Number(bookingId), paymentType: 'PAYMENT' }),
		);
		// The visitor may have opened another booking while the server was waking up
		if (openIdRef.current !== bookingId) return;
		if (createPayment.fulfilled.match(result)) openCheckout(result.payload.sessionUrl);
		// The payment may exist already: the next try must see it
		else load();
	};

	if (loading)
		return (
			<div className="payment-page">
				<p className="text-center">{t('common.loading')}</p>
			</div>
		);

	if (error || !booking)
		return (
			<div className="payment-page">
				<div className="payment-card payment-checkout">
					<ErrorState message={getApiErrorMessage(error, t('payment.loadError'))} onRetry={load} />
					<Link to="/my-bookings" className="payment-button">
						{t('payment.backToBookings')}
					</Link>
				</div>
			</div>
		);

	const state = paymentState(existingPayment, booking.status);
	const isPaid = state === 'PAID';
	const { canPay } = bookingActions(booking, new Date());

	return (
		<div className="payment-page">
			<div className="payment-card payment-checkout">
				<h2 className="payment-title">{isPaid ? t('payment.successTitle') : t('payment.title')}</h2>
				<p className="payment-subtitle">
					{isPaid ? t('payment.paidDescription') : t('payment.subtitle')}
				</p>

				{existingPayment && (
					<div className="payment-status-row">
						<StatusBadge status={state} context="payment" />
					</div>
				)}

				<div className="payment-info">
					<p>
						<strong>{t('payment.accommodation')}:</strong>{' '}
						{localized(booking?.accommodation?.name, booking?.accommodation?.nameUk, lang) || '—'},{' '}
						{mapCity(booking?.accommodation?.city ?? '', t) || '—'}
					</p>
					<p>
						<strong>{t('payment.address')}:</strong>{' '}
						{localized(
							booking?.accommodation?.location,
							booking?.accommodation?.locationUk,
							lang,
						) || '—'}
					</p>
					<p>
						<strong>{t('payment.dates')}:</strong> {formatDay(booking.checkInDate)} →{' '}
						{formatDay(booking.checkOutDate)}
					</p>
					<p className="payment-amount">
						<Banknote className="icon" /> {formatMoney(amount)}
					</p>
				</div>

				{isPaid && (
					<Link to="/my-payments" className="payment-button">
						{t('payment.backToPayments')}
					</Link>
				)}
				{!isPaid && !canPay && (
					<p className="text-center">
						{booking.status === 'CANCELED' ? t('payment.bookingCanceled') : t('payment.cannotPay')}
					</p>
				)}
				{canPay && (
					<button
						type="button"
						className="payment-button"
						onClick={handlePay}
						disabled={createStatus === 'loading'}
					>
						<CreditCard />
						{createStatus === 'loading' ? t('common.processing') : t('payment.payNow')}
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
			</div>
		</div>
	);
};

export default Payment;
