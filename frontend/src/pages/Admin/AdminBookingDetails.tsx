import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getAccommodationById } from '../../api/accommodations/accommodationService';
import { fetchBookingById } from '../../api/bookings/bookingsService';
import AccommodationImage from '../../components/AccommodationImage';
import ErrorState from '../../components/ErrorState';
import Notification from '../../components/Notification';
import StatusSelect from '../../components/selects/StatusSelect';
import { FormSkeleton } from '../../components/skeletons';
import { useDemoRules } from '../../hooks/useDemoRules';
import { useAppDispatch } from '../../store/hooks';
import { deleteBooking, updateBookingStatus } from '../../store/slices/bookingsSlice';
import type { Accommodation, Booking, BookingStatus } from '../../types';
import { getApiErrorMessage } from '../../utils/accommodationPayload';
import { calcNights, formatDate } from '../../utils/dateCalc';
import { localized, mapCity, mapStatus } from '../../utils/translations';

import '../../styles/components/booking/_booking-details.scss';

const AdminBookingDetails = () => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const { id } = useParams<{ id: string }>();
	const navigate = useNavigate();
	const dispatch = useAppDispatch();
	const { isDemoManager, canSetBookingStatus } = useDemoRules();

	const [booking, setBooking] = useState<Booking | null>(null);
	const [accommodation, setAccommodation] = useState<Accommodation | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(async () => {
		if (!id) return;
		setLoading(true);
		setError(null);
		try {
			const bookingData = await fetchBookingById(id);
			setBooking(bookingData);

			try {
				const acc = await getAccommodationById(bookingData.accommodationId);
				setAccommodation(acc);
			} catch {
				/* accommodation fetch failed silently */
			}
		} catch (err: unknown) {
			setError(getApiErrorMessage(err, t('booking.loadError')));
		} finally {
			setLoading(false);
		}
	}, [id, t]);

	useEffect(() => {
		load();
	}, [load]);

	const [actionError, setActionError] = useState<string | null>(null);

	// Update the page only after the server accepted the change
	const handleStatusChange = async (newStatus: string) => {
		if (!booking) return;
		const result = await dispatch(updateBookingStatus({ booking, status: newStatus }));
		if (updateBookingStatus.fulfilled.match(result)) {
			setBooking({ ...booking, status: newStatus as BookingStatus });
		} else {
			setActionError((result.payload as string | undefined) ?? t('admin.updateError'));
		}
	};

	const handleDelete = async () => {
		if (!booking || !window.confirm(t('booking.deleteConfirm'))) return;
		const result = await dispatch(deleteBooking(booking.id));
		if (deleteBooking.fulfilled.match(result)) {
			navigate('/admin/bookings');
		} else {
			setActionError((result.payload as string | undefined) ?? t('booking.deleteError'));
		}
	};

	if (loading) return <FormSkeleton />;
	if (error || !booking)
		return (
			<div className="container" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
				<ErrorState message={error || t('booking.notFoundError')} onRetry={load} />
				<Link to="/admin/bookings" className="btn-primary" style={{ marginTop: '1rem' }}>
					{t('common.back')}
				</Link>
			</div>
		);

	const { label: statusLabel, color: statusColor } = mapStatus(booking.status, t);
	const nights = calcNights(booking.checkInDate, booking.checkOutDate);
	const totalPrice = accommodation ? nights * accommodation.dailyRate : null;

	return (
		<div className="booking-details-page container">
			{actionError && (
				<Notification message={actionError} type="danger" onClose={() => setActionError(null)} />
			)}
			<div className="booking-details-header">
				<Link to="/admin/bookings" className="btn-secondary" style={{ marginBottom: '1rem' }}>
					← {t('booking.backToList')}
				</Link>
				<h1 className="section-heading">{t('booking.detailsTitle')}</h1>
			</div>

			<div className="booking-details-card">
				<div className="booking-details-image">
					<AccommodationImage
						src={accommodation?.image}
						alt={
							localized(accommodation?.name, accommodation?.nameUk, lang) ||
							t('accommodations.imageAlt')
						}
					/>
				</div>

				<div className="booking-details-info">
					<h3>
						{localized(accommodation?.name, accommodation?.nameUk, lang) ||
							t('accommodations.noName')}
					</h3>
					<p className="booking-location">
						{mapCity(accommodation?.city, t)},{' '}
						{localized(accommodation?.location, accommodation?.locationUk, lang)}
					</p>

					<div className="booking-details-content">
						<p>
							<strong>{t('booking.checkInDate')}:</strong> {formatDate(booking.checkInDate)}
						</p>
						<p>
							<strong>{t('booking.checkOutDate')}:</strong> {formatDate(booking.checkOutDate)}
						</p>
						<p>
							<strong>{t('booking.totalPrice')}:</strong>{' '}
							{totalPrice ? `${totalPrice} ${t('common.currency')}` : '—'}
						</p>
						<p>
							<strong>{t('booking.status')}:</strong>{' '}
							<span className="status-badge" style={{ backgroundColor: statusColor }}>
								{statusLabel}
							</span>
						</p>
					</div>

					<div
						className="booking-details-actions"
						style={{ marginTop: '1.5rem', display: 'flex', gap: '1rem', alignItems: 'center' }}
					>
						{canSetBookingStatus(booking) && (
							<StatusSelect type="booking" value={booking.status} onChange={handleStatusChange} />
						)}
						{!isDemoManager && (
							<button type="button" className="btn-danger" onClick={handleDelete}>
								{t('common.delete')}
							</button>
						)}
					</div>
				</div>
			</div>
		</div>
	);
};

export default AdminBookingDetails;
