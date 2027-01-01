import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { cancelBooking, deleteBooking, fetchBookingById } from '../api/bookings/bookingsService';
import BookingActions from '../components/booking/BookingActions';
import BookingBadges from '../components/booking/BookingBadges';
import BookingSummary from '../components/booking/BookingSummary';
import Notification from '../components/Notification';
import PageState from '../components/PageState';
import { FormSkeleton } from '../components/skeletons';
import { useListPath } from '../hooks/useListPath';
import { useLoadById } from '../hooks/useLoadById';
import { usePageAction } from '../hooks/usePageAction';
import { useQuestion } from '../hooks/useQuestion';
import type { Booking } from '../types';
import { getApiErrorMessage } from '../utils/accommodationPayload';
import { bookingActions } from '../utils/bookingRules';
import { cancelQuestion, deleteBookingQuestion } from '../utils/questions';
import { localized } from '../utils/translations';

const BookingDetails = () => {
	const { t, i18n } = useTranslation();
	const { id } = useParams<{ id: string }>();
	const navigate = useNavigate();
	const listPath = useListPath('/my-bookings');
	const { ask, questionWindow } = useQuestion();
	const { run, isSaving, headingRef, notice, tell, closeNotice } = usePageAction(id);

	// The booking already includes its accommodation and payment
	const { data, setData, loading, error, load } = useLoadById<Booking>(fetchBookingById, id);
	// While another booking loads, the old one is still here
	const booking = loading || error ? null : data;

	/** The same request also repeats a refund that did not go through. */
	const sendCancel = (asked: Booking) =>
		run(
			() => cancelBooking(asked.id),
			(canceled) => {
				setData(canceled);
				if (bookingActions(canceled, new Date()).canRepeatRefund) tell(t('booking.refundWaiting'));
			},
			t('booking.cancelError'),
		);

	const handleCancel = async (asked: Booking) => {
		if (await ask(cancelQuestion(asked, t))) await sendCancel(asked);
	};

	const handleDelete = async (asked: Booking) => {
		if (!(await ask(deleteBookingQuestion(asked, t)))) return;
		await run(
			() => deleteBooking(asked.id),
			// «Back» must not open a booking that is gone
			() => navigate(listPath, { replace: true }),
			t('booking.deleteError'),
		);
	};

	const name = localized(
		booking?.accommodation?.name,
		booking?.accommodation?.nameUk,
		i18n.language,
	);

	return (
		<div className="account-page">
			{notice && (
				<Notification
					key={notice.message}
					message={notice.message}
					type={notice.type}
					onClose={closeNotice}
					scrollIntoView
				/>
			)}
			<Link to={listPath} className="back-link">
				← {t('booking.backToList')}
			</Link>
			<h1 ref={headingRef} tabIndex={-1}>
				{name || t('booking.detailsTitle')}
			</h1>

			<PageState
				isLoading={loading}
				error={error ? getApiErrorMessage(error, t('booking.loadError')) : null}
				onRetry={load}
				isEmpty={!booking}
				skeleton={<FormSkeleton />}
				empty={<p>{t('booking.notFoundError')}</p>}
			>
				{booking && (
					<>
						<BookingBadges booking={booking} />
						<div className="booking-columns">
							<BookingSummary booking={booking} />
							<BookingActions
								booking={booking}
								isSaving={isSaving}
								onCancel={() => handleCancel(booking)}
								onRepeatRefund={() => sendCancel(booking)}
								onDelete={() => handleDelete(booking)}
							/>
						</div>
					</>
				)}
			</PageState>
			{questionWindow}
		</div>
	);
};

export default BookingDetails;
