import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { cancelBooking, fetchBookingById } from '../api/bookings/bookingsService';
import BookingActions from '../components/booking/BookingActions';
import BookingSummary from '../components/booking/BookingSummary';
import ErrorState from '../components/ErrorState';
import Notification from '../components/Notification';
import { FormSkeleton } from '../components/skeletons';
import { useLoadById, useOpenId } from '../hooks/useLoadById';
import { useQuestion } from '../hooks/useQuestion';
import { useAppDispatch } from '../store/hooks';
import { deleteBooking } from '../store/slices/bookingsSlice';
import type { Booking } from '../types';
import { getApiErrorMessage } from '../utils/accommodationPayload';
import { bookingActions } from '../utils/bookingRules';
import { cancelQuestion, deleteBookingQuestion } from '../utils/questions';

import '../styles/components/booking/_booking-card.scss';
import '../styles/components/booking/_booking-details.scss';

/** Shown over the booking to which it belongs. */
type Notice = { id?: string; message: string; type?: string };

const BookingDetails = () => {
	const { t } = useTranslation();
	const { id } = useParams<{ id: string }>();
	const navigate = useNavigate();
	const dispatch = useAppDispatch();
	const { ask, questionWindow } = useQuestion();

	// The booking already includes its accommodation and payment
	const {
		data: booking,
		setData: setBooking,
		loading,
		error: loadError,
		load,
	} = useLoadById(fetchBookingById, id);
	const openIdRef = useOpenId(id);
	const [notice, setNotice] = useState<Notice | null>(null);
	const closeNotice = useCallback(() => setNotice(null), []);

	/** The same request also repeats a refund that did not go through. */
	const sendCancel = async () => {
		setNotice(null);
		try {
			const canceled = await cancelBooking(Number(id));
			if (openIdRef.current !== id) return;
			setBooking(canceled);
			if (bookingActions(canceled, new Date()).canRepeatRefund) {
				setNotice({ id, message: t('booking.refundWaiting'), type: 'info' });
			}
		} catch (err: unknown) {
			setNotice({ id, message: getApiErrorMessage(err, t('booking.cancelError')) });
		}
	};

	const handleCancel = async (asked: Booking) => {
		if (await ask(cancelQuestion(asked, t))) await sendCancel();
	};

	const handleDelete = async (asked: Booking) => {
		if (!(await ask(deleteBookingQuestion(asked, t)))) return;
		setNotice(null);
		const result = await dispatch(deleteBooking(asked.id));
		if (deleteBooking.rejected.match(result)) {
			setNotice({ id, message: result.payload ?? t('booking.deleteError') });
		} else if (openIdRef.current === id) navigate('/my-bookings');
	};

	if (loading) return <FormSkeleton />;
	if (loadError)
		return (
			<ErrorState message={getApiErrorMessage(loadError, t('booking.loadError'))} onRetry={load} />
		);
	if (!booking) return <p className="text-center">{t('booking.notFoundError')}</p>;

	return (
		<div className="container booking-details-page">
			{notice && notice.id === id && (
				<Notification
					key={notice.message}
					message={notice.message}
					type={notice.type ?? 'danger'}
					onClose={closeNotice}
					scrollIntoView
				/>
			)}
			<h1 className="section-heading">{t('booking.detailsTitle')}</h1>

			<div className="details-grid">
				<BookingSummary booking={booking} />
				<BookingActions
					booking={booking}
					onCancel={() => handleCancel(booking)}
					onRepeatRefund={sendCancel}
					onDelete={() => handleDelete(booking)}
				/>
			</div>
			{questionWindow}
		</div>
	);
};

export default BookingDetails;
