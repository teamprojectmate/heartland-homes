import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { cancelBooking, fetchBookingById } from '../api/bookings/bookingsService';
import BookingActions from '../components/booking/BookingActions';
import BookingSummary from '../components/booking/BookingSummary';
import ErrorState from '../components/ErrorState';
import { FormSkeleton } from '../components/skeletons';
import { useLoadById, useOpenId } from '../hooks/useLoadById';
import { useAppDispatch } from '../store/hooks';
import { deleteBooking } from '../store/slices/bookingsSlice';
import { getApiErrorMessage } from '../utils/accommodationPayload';

import '../styles/components/booking/_booking-card.scss';
import '../styles/components/booking/_booking-details.scss';

const BookingDetails = () => {
	const { t } = useTranslation();
	const { id } = useParams<{ id: string }>();
	const navigate = useNavigate();
	const dispatch = useAppDispatch();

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

	return (
		<div className="container booking-details-page">
			<h1 className="section-heading">{t('booking.detailsTitle')}</h1>

			<div className="details-grid">
				<BookingSummary booking={booking} />
				<BookingActions booking={booking} onCancel={handleCancel} onDelete={handleDelete} />
			</div>
		</div>
	);
};

export default BookingDetails;
