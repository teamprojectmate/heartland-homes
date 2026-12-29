import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { cancelBooking, fetchBookingById } from '../api/bookings/bookingsService';
import AccommodationImage from '../components/AccommodationImage';
import ErrorState from '../components/ErrorState';
import { FormSkeleton } from '../components/skeletons';
import { useDemoRules } from '../hooks/useDemoRules';
import { useLoadById, useOpenId } from '../hooks/useLoadById';
import { useAppDispatch } from '../store/hooks';
import { deleteBooking } from '../store/slices/bookingsSlice';
import { getApiErrorMessage } from '../utils/accommodationPayload';
import { formatDay } from '../utils/dateCalc';
import { formatMoney } from '../utils/formatMoney';
import { localized, mapCity, mapStatus } from '../utils/translations';

import '../styles/components/booking/_booking-card.scss';
import '../styles/components/booking/_booking-details.scss';

const BookingDetails = () => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const { id } = useParams<{ id: string }>();
	const navigate = useNavigate();
	const dispatch = useAppDispatch();
	const { isDemoManager } = useDemoRules();

	// The booking already includes its accommodation and payment
	const {
		data: booking,
		setData: setBooking,
		loading,
		error: loadError,
		load,
	} = useLoadById(fetchBookingById, id);
	const openIdRef = useOpenId(id);
	const [failedAction, setFailedAction] = useState<{ id?: string; message: string } | null>(null);
	const actionError = failedAction?.id === id ? failedAction?.message : undefined;

	const hasPayment = !!booking?.payment;
	const isPaid = booking?.payment?.status === 'PAID';

	const handleCancel = async () => {
		if (window.confirm(t('booking.cancelConfirm'))) {
			try {
				await cancelBooking(Number(id));
				if (openIdRef.current !== id) return;
				setBooking((prev) => (prev ? { ...prev, status: 'CANCELED' as const } : prev));
			} catch (err: unknown) {
				setFailedAction({ id, message: getApiErrorMessage(err, t('booking.cancelError')) });
			}
		}
	};

	const handleDelete = async () => {
		if (window.confirm(t('booking.deleteConfirm'))) {
			const result = await dispatch(deleteBooking(Number(id)));
			if (deleteBooking.rejected.match(result)) {
				setFailedAction({ id, message: result.payload ?? t('booking.deleteError') });
			} else if (openIdRef.current === id) navigate('/my-bookings');
		}
	};

	const handleRetry = () => {
		setFailedAction(null);
		load();
	};

	if (loading) return <FormSkeleton />;
	if (loadError || actionError)
		return (
			<ErrorState
				message={actionError ?? getApiErrorMessage(loadError, t('booking.loadError'))}
				onRetry={handleRetry}
			/>
		);
	if (!booking) return <p className="text-center">{t('booking.notFoundError')}</p>;

	const status = mapStatus(booking.status, t);

	return (
		<div className="container booking-details-page">
			<h1 className="section-heading">{t('booking.detailsTitle')}</h1>

			<div className="details-grid">
				<div className="booking-info-card">
					<AccommodationImage
						src={booking.accommodation?.image}
						alt={t('accommodations.accommodation')}
						className="booking-image"
					/>
					<div className="booking-info-header">
						<h3 className="card-title">
							{localized(booking.accommodation?.name, booking.accommodation?.nameUk, lang) ||
								t('accommodations.accommodation')}
						</h3>
						<p className="card-subtitle">
							{mapCity(booking.accommodation?.city ?? '', t) || '—'},{' '}
							{localized(
								booking.accommodation?.location,
								booking.accommodation?.locationUk,
								lang,
							) || '—'}
						</p>
					</div>

					<div className="booking-details-content">
						<p>
							<strong>{t('booking.checkInDate')}:</strong> {formatDay(booking.checkInDate)}
						</p>
						<p>
							<strong>{t('booking.checkOutDate')}:</strong> {formatDay(booking.checkOutDate)}
						</p>
						<p>
							<strong>{t('booking.status')}:</strong>{' '}
							<span className={`badge badge-status badge-status-${status.slug}`}>
								{status.label}
							</span>
						</p>
						<p>
							<strong>{t('booking.payment')}:</strong>{' '}
							{isPaid ? (
								<span className="badge badge-status badge-status-paid">{t('booking.paid')}</span>
							) : (
								<span className="badge badge-status badge-status-pending">
									{t('booking.unpaid')}
								</span>
							)}
						</p>
						<p className="total-price">
							<strong>{t('booking.totalPrice')}:</strong>{' '}
							<span className="price">{formatMoney(booking.totalPrice)}</span>
						</p>
					</div>
				</div>

				<div className="actions-card">
					<div className="booking-price">
						<span className="price">{formatMoney(booking.totalPrice)}</span>
					</div>

					{!hasPayment && booking.status === 'PENDING' && (
						<button
							type="button"
							className="btn btn-success"
							onClick={() => navigate(`/payment/${booking.id}`)}
						>
							{t('booking.pay')}
						</button>
					)}
					{!isDemoManager && !isPaid && booking.status !== 'CANCELED' && (
						<button type="button" className="btn btn-danger" onClick={handleCancel}>
							{t('booking.cancelBooking')}
						</button>
					)}
					{!isDemoManager && booking.status === 'CANCELED' && (
						<button type="button" className="btn btn-secondary" onClick={handleDelete}>
							{t('booking.deleteBooking')} <Trash2 />
						</button>
					)}

					<Link to="/my-bookings" className="btn btn-secondary">
						{t('booking.backToList')}
					</Link>
				</div>
			</div>
		</div>
	);
};

export default BookingDetails;
