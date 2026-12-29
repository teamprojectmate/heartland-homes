import type { TFunction } from 'i18next';
import { Banknote, CreditCard } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Pagination from '../../components/Pagination';
import { CardSkeleton } from '../../components/skeletons';
import StatusBadge from '../../components/status/StatusBadge';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchPaymentsByUser, resetPaymentsList } from '../../store/slices/paymentsSlice';
import type { Payment } from '../../types';
import { bookingActions, paymentState } from '../../utils/bookingRules';
import { formatDate, formatDay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { getStatusLabel } from '../../utils/statusLabels';
import { localized } from '../../utils/translations';
import '../../styles/components/payment/_payments-list.scss';

/** The background of the card has the same tone as the badge. */
const toneOf = (payment: Payment, t: TFunction): string =>
	getStatusLabel(paymentState(payment, payment.booking?.status), t, 'payment').className.replace(
		'badge-status-',
		'',
	);

const PaymentAction = ({ payment }: { payment: Payment }) => {
	const { t } = useTranslation();
	const { booking, bookingId } = payment;
	return booking && bookingActions({ ...booking, payment }, new Date()).canPay ? (
		<Link to={`/payment/${bookingId}`} className="btn btn-warning">
			{t('booking.pay')}
		</Link>
	) : (
		<Link to={`/my-bookings/${bookingId}`} className="btn btn-primary btn-sm">
			{t('common.details')}
		</Link>
	);
};

const PaymentsList = () => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const dispatch = useAppDispatch();
	const { fetchStatus, loadError, totalPages } = useAppSelector((state) => state.payments);
	const { isAuthenticated, user } = useAppSelector((state) => state.auth);

	const [page, setPage] = useState(0);
	const [payments, setPayments] = useState<Payment[]>([]);
	const size = 5;

	const pageable = useMemo(() => ({ page, size, sort: ['id,desc'] }), [page]);

	useEffect(() => {
		dispatch(resetPaymentsList());
	}, [dispatch]);

	const loadPayments = useCallback(async () => {
		if (isAuthenticated && user?.id) {
			const action = await dispatch(fetchPaymentsByUser({ userId: user.id, pageable }));
			const payload = action.payload as { content?: Payment[] } | undefined;
			// The API embeds the booking and its accommodation — no per-payment requests needed
			setPayments(payload?.content || []);
		}
	}, [dispatch, isAuthenticated, user, pageable]);

	useEffect(() => {
		loadPayments();
	}, [loadPayments]);

	if (fetchStatus === 'loading')
		return (
			<div className="container page">
				<div className="cards-grid">
					<CardSkeleton />
					<CardSkeleton />
					<CardSkeleton />
				</div>
			</div>
		);
	if (loadError) return <ErrorState message={loadError} onRetry={loadPayments} />;

	return (
		<div className="container payments-page">
			<h2 className="auth-title">{t('payment.myPayments')}</h2>

			{payments.length === 0 ? (
				<EmptyState
					icon={CreditCard}
					title={t('payment.noPayments')}
					description={t('payment.noPaymentsDesc')}
					actionLabel={t('accommodations.browseAll')}
					actionTo="/accommodations"
				/>
			) : (
				<>
					<div className="payments-grid">
						{payments.map((p) => (
							<div className={`payment-card ${toneOf(p, t)}`} key={p.id}>
								<div className="payment-card-header">
									<h4>
										<span className="icon-chip">
											<CreditCard />
										</span>{' '}
										{t('payment.paymentId', { id: p.id })}
									</h4>
									<StatusBadge status={paymentState(p, p.booking?.status)} context="payment" />
								</div>

								<div className="payment-card-body">
									<p>
										<strong>{t('payment.accommodation')}:</strong>{' '}
										{localized(
											p.booking?.accommodation?.name,
											p.booking?.accommodation?.nameUk,
											lang,
										) || '—'}
									</p>
									<p>
										<strong>{t('payment.address')}:</strong>{' '}
										{localized(
											p.booking?.accommodation?.location,
											p.booking?.accommodation?.locationUk,
											lang,
										) || '—'}
									</p>
									{p.booking?.checkInDate && (
										<p>
											<strong>{t('payment.dates')}:</strong> {formatDay(p.booking.checkInDate)} →{' '}
											{formatDay(p.booking.checkOutDate)}
										</p>
									)}
									<div className="payment-amount">
										<div className="left">
											<Banknote className="icon" />
											{formatMoney(p.amount)}
										</div>
										<img src="/assets/visa.svg" alt="VISA" className="system-logo" />
									</div>
									{p.createdAt && <p className="payment-date">{formatDate(p.createdAt)}</p>}
								</div>

								<div className="payment-card-footer">
									<PaymentAction payment={p} />
								</div>
							</div>
						))}
					</div>

					<Pagination
						page={page}
						totalPages={totalPages}
						onPageChange={(newPage: number) => setPage(newPage)}
					/>
				</>
			)}
		</div>
	);
};

export default PaymentsList;
