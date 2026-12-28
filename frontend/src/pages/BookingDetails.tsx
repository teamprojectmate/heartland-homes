import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FaTrash } from 'react-icons/fa';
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
import { calcNights, formatDate } from '../utils/dateCalc';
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

	const enrichedBooking = useMemo(() => {
		if (!booking) return null;
		const payment = booking.payment;

		let fixedStatus = booking.status;
		if (payment?.status === 'PAID' && booking.status === 'PENDING') {
			fixedStatus = 'CONFIRMED';
		}

		return { ...booking, payment, status: fixedStatus };
	}, [booking]);

	const hasPayment = !!enrichedBooking?.payment;
	const isPaid = enrichedBooking?.payment?.status === 'PAID';
	const { label: statusLabel, color: statusColor } = enrichedBooking
		? mapStatus(enrichedBooking.status, t)
		: { label: '—', color: '#ccc' };

	const nights =
		enrichedBooking?.checkInDate && enrichedBooking?.checkOutDate
			? calcNights(enrichedBooking.checkInDate, enrichedBooking.checkOutDate)
			: 0;

	const totalPrice =
		enrichedBooking?.totalPrice ||
		(enrichedBooking?.accommodation?.dailyRate
			? enrichedBooking.accommodation.dailyRate * nights
			: null);

	const handleCancel = async () => {
		if (window.confirm(t('booking.cancelConfirm'))) {
			try {
				await cancelBooking(Number(id));
				if (openIdRef.current !== id) return;
				setBooking((prev) => (prev ? { ...prev, status: 'CANCELED' as const } : prev));
			} catch {
				setFailedAction({ id, message: t('booking.cancelError') });
			}
		}
	};

	const handleDelete = async () => {
		if (window.confirm(t('booking.deleteConfirm'))) {
			try {
				await dispatch(deleteBooking(Number(id))).unwrap();
				if (openIdRef.current === id) navigate('/my-bookings');
			} catch {
				setFailedAction({ id, message: t('booking.deleteError') });
			}
		}
	};

	const handleRetry = () => {
		setFailedAction(null);
		load();
	};

	const handlePay = () => {
		if (!enrichedBooking) return;
		navigate(`/payment/${enrichedBooking.id}`, {
			state: {
				amount: totalPrice,
				accommodation: enrichedBooking.accommodation,
				dates: {
					checkIn: enrichedBooking.checkInDate,
					checkOut: enrichedBooking.checkOutDate,
				},
			},
		});
	};

	if (loading) return <FormSkeleton />;
	if (loadError || actionError)
		return (
			<ErrorState
				message={actionError ?? getApiErrorMessage(loadError, t('booking.loadError'))}
				onRetry={handleRetry}
			/>
		);
	if (!enrichedBooking) return <p className="text-center">{t('booking.notFoundError')}</p>;

	return (
		<div className="container booking-details-page">
			<h1 className="section-heading">{t('booking.detailsTitle')}</h1>

			<div className="details-grid">
				<div className="booking-info-card">
					<AccommodationImage
						src={enrichedBooking.accommodation?.image}
						alt={t('accommodations.accommodation')}
						className="booking-image"
					/>
					<div className="booking-info-header">
						<h3 className="card-title">
							{localized(
								enrichedBooking.accommodation?.name,
								enrichedBooking.accommodation?.nameUk,
								lang,
							) || t('accommodations.accommodation')}
						</h3>
						<p className="card-subtitle">
							{mapCity(enrichedBooking.accommodation?.city ?? '', t) || '—'},{' '}
							{localized(
								enrichedBooking.accommodation?.location,
								enrichedBooking.accommodation?.locationUk,
								lang,
							) || '—'}
						</p>
					</div>

					<div className="booking-details-content">
						<p>
							<strong>{t('booking.checkInDate')}:</strong> {formatDate(enrichedBooking.checkInDate)}
						</p>
						<p>
							<strong>{t('booking.checkOutDate')}:</strong>{' '}
							{formatDate(enrichedBooking.checkOutDate)}
						</p>
						<p>
							<strong>{t('booking.status')}:</strong>{' '}
							<span className="badge" style={{ backgroundColor: statusColor }}>
								{statusLabel}
							</span>
						</p>
						<p>
							<strong>{t('booking.payment')}:</strong>{' '}
							{isPaid ? (
								<span className="badge badge-success">{t('booking.paid')}</span>
							) : (
								<span className="badge badge-warning">{t('booking.unpaid')}</span>
							)}
						</p>
						<p className="total-price">
							<strong>{t('booking.totalPrice')}:</strong>{' '}
							{totalPrice ? (
								<span className="price">
									{totalPrice} {t('common.currency')}
								</span>
							) : (
								<span className="text-muted">—</span>
							)}
						</p>
					</div>
				</div>

				<div className="actions-card">
					<div className="booking-price">
						<span className="price">{totalPrice || '—'}</span>
						<span className="currency">{t('common.currency')}</span>
					</div>

					{!hasPayment && enrichedBooking.status === 'PENDING' && (
						<button type="button" className="btn btn-success" onClick={handlePay}>
							{t('booking.pay')}
						</button>
					)}
					{!isDemoManager && !isPaid && enrichedBooking.status !== 'CANCELED' && (
						<button type="button" className="btn btn-danger" onClick={handleCancel}>
							{t('booking.cancelBooking')}
						</button>
					)}
					{!isDemoManager && enrichedBooking.status === 'CANCELED' && (
						<button type="button" className="btn btn-secondary" onClick={handleDelete}>
							{t('booking.deleteBooking')} <FaTrash />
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
