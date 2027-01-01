import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
	deleteBooking,
	fetchBookingById,
	updateBookingStatus,
} from '../../api/bookings/bookingsService';
import AccommodationImage from '../../components/AccommodationImage';
import BookingBadges from '../../components/booking/BookingBadges';
import BookingGuests from '../../components/booking/BookingGuests';
import ErrorState from '../../components/ErrorState';
import Notification from '../../components/Notification';
import { FormSkeleton } from '../../components/skeletons';
import { useListPath } from '../../hooks/useListPath';
import { useLoadById } from '../../hooks/useLoadById';
import { usePageAction } from '../../hooks/usePageAction';
import { useQuestion } from '../../hooks/useQuestion';
import type { Booking } from '../../types';
import { getApiErrorMessage } from '../../utils/accommodationPayload';
import { paymentState } from '../../utils/bookingRules';
import { formatDay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { deleteBookingQuestion, statusQuestion } from '../../utils/questions';
import { localized, mapCity } from '../../utils/translations';
import AdminBookingActions from './AdminBookingActions';

const BookingCard = ({ booking }: { booking: Booking }) => {
	const { t, i18n } = useTranslation();
	const { accommodation } = booking;
	const payment = paymentState(booking.payment, booking.status);
	const name = localized(accommodation?.name, accommodation?.nameUk, i18n.language);

	return (
		<>
			<div className="booking-details-image">
				<AccommodationImage src={accommodation?.image} alt={name || t('accommodations.imageAlt')} />
			</div>

			<h2>{name || t('accommodations.noName')}</h2>
			<BookingBadges booking={booking} />
			<p className="booking-location">
				{mapCity(accommodation?.city, t)},{' '}
				{localized(accommodation?.location, accommodation?.locationUk, i18n.language)}
			</p>

			<div className="booking-details-content">
				<p>
					<strong>{t('booking.checkInDate')}:</strong> {formatDay(booking.checkInDate)}
				</p>
				<p>
					<strong>{t('booking.checkOutDate')}:</strong> {formatDay(booking.checkOutDate)}
				</p>
				<BookingGuests booking={booking} />
				<p>
					<strong>{t('booking.totalPrice')}:</strong> {formatMoney(booking.totalPrice)}
				</p>
				{payment === 'REFUND_FAILED' && <p>{t('booking.refundFailedText')}</p>}
			</div>
		</>
	);
};

const AdminBookingDetails = () => {
	const { t } = useTranslation();
	const { id } = useParams<{ id: string }>();
	const navigate = useNavigate();
	const listPath = useListPath('/admin/bookings');
	const { ask, questionWindow } = useQuestion();
	const {
		data: booking,
		setData: setBooking,
		loading,
		error,
		load,
	} = useLoadById<Booking>(fetchBookingById, id);
	const { run, isSaving, headingRef, notice, closeNotice } = usePageAction(id);

	const handleStatusChange = async (shown: Booking, next: string) => {
		const question = statusQuestion(shown, next, t);
		if (question && !(await ask(question))) return;
		run(() => updateBookingStatus(shown.id, next), setBooking, 'Failed to update booking status');
	};

	const handleDelete = async (shown: Booking) => {
		if (!(await ask(deleteBookingQuestion(shown, t)))) return;
		run(
			() => deleteBooking(shown.id),
			// «Back» must not open a booking that is gone
			() => navigate(listPath, { replace: true }),
			'Failed to delete booking',
		);
	};

	const renderBooking = () => {
		if (loading) return <FormSkeleton />;
		if (error || !booking)
			return (
				<ErrorState
					message={getApiErrorMessage(error, t('booking.notFoundError'))}
					onRetry={load}
				/>
			);
		return (
			<div className="booking-info-card">
				<BookingCard booking={booking} />
				<AdminBookingActions
					booking={booking}
					isSaving={isSaving}
					onStatusChange={(next) => handleStatusChange(booking, next)}
					onDelete={() => handleDelete(booking)}
				/>
			</div>
		);
	};

	return (
		<div className="admin-booking">
			{notice && (
				<Notification
					message={notice.message}
					type={notice.type}
					onClose={closeNotice}
					scrollIntoView
				/>
			)}
			<Link to={listPath} className="back-link">
				← {t('booking.backToList')}
			</Link>
			<div className="admin-heading">
				<h1 ref={headingRef} tabIndex={-1}>
					{t('booking.detailsTitle')}
				</h1>
			</div>
			{renderBooking()}
			{questionWindow}
		</div>
	);
};

export default AdminBookingDetails;
