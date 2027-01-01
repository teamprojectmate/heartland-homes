import { ClipboardList } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { BookingList } from '../../components/booking/index';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Notification from '../../components/Notification';
import { CardSkeleton } from '../../components/skeletons';
import { useDemoRules } from '../../hooks/useDemoRules';
import { useQuestion } from '../../hooks/useQuestion';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { selectIsSignedIn } from '../../store/slices/authSlice';
import { cancelBooking, fetchMyBookings, setPage } from '../../store/slices/bookingsSlice';
import type { Booking } from '../../types';
import { bookingActions } from '../../utils/bookingRules';
import { cancelQuestion } from '../../utils/questions';

import '../../styles/components/booking/_bookings.scss';
import '../../styles/components/_cards.scss';

const NO_NOTIFICATION = { message: '', type: '' };

const MyBookings = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const dispatch = useAppDispatch();
	const { isDemoManager } = useDemoRules();
	const { ask, questionWindow } = useQuestion();

	const [notification, setNotification] = useState(NO_NOTIFICATION);
	const clearNotification = useCallback(() => setNotification(NO_NOTIFICATION), []);

	const isAuthenticated = useAppSelector(selectIsSignedIn);
	const { bookings, status, loadError, page, totalPages } = useAppSelector(
		(state) => state.bookings,
	);

	useEffect(() => {
		if (!isAuthenticated) navigate('/login');
	}, [isAuthenticated, navigate]);

	useEffect(() => {
		if (!isAuthenticated) return;
		dispatch(fetchMyBookings({ page, size: 5 }));
	}, [isAuthenticated, dispatch, page]);

	useEffect(() => {
		if (status === 'succeeded' && bookings.length === 0 && page > 0) {
			dispatch(setPage(page - 1));
		}
	}, [status, bookings.length, page, dispatch]);

	const handlePageChange = (newPage: number) => {
		dispatch(setPage(newPage));
	};

	const handleCancelBooking = async (booking: Booking) => {
		if (!(await ask(cancelQuestion(booking, t)))) return;
		clearNotification();
		const result = await dispatch(cancelBooking(booking.id));
		if (cancelBooking.fulfilled.match(result)) {
			const { canRepeatRefund } = bookingActions(result.payload, new Date());
			setNotification(
				canRepeatRefund
					? { message: t('booking.refundWaiting'), type: 'info' }
					: { message: t('booking.cancelSuccess'), type: 'success' },
			);
		} else {
			setNotification({ message: result.payload ?? t('booking.cancelError'), type: 'danger' });
		}
	};

	const handlePayBooking = (bookingId: number) => {
		navigate(`/payment/${bookingId}`);
	};

	if (status === 'loading') {
		return (
			<div className="container page">
				<h1 className="text-center">{t('booking.myBookings')}</h1>
				<div className="page-skeleton__grid">
					<CardSkeleton />
					<CardSkeleton />
					<CardSkeleton />
				</div>
			</div>
		);
	}

	if (loadError)
		return (
			<ErrorState
				message={loadError}
				onRetry={() => dispatch(fetchMyBookings({ page, size: 5 }))}
			/>
		);

	const filteredBookings = bookings.filter((booking) => booking.status !== 'CANCELED');

	const hasActiveBookingsOnThisPage = filteredBookings.length > 0;

	return (
		<div className="container page">
			<h1 className="text-center">{t('booking.myBookings')}</h1>
			{notification.message && (
				<Notification
					message={notification.message}
					type={notification.type}
					onClose={clearNotification}
					scrollIntoView
				/>
			)}

			{hasActiveBookingsOnThisPage ? (
				<BookingList
					bookings={filteredBookings}
					onCancel={isDemoManager ? undefined : handleCancelBooking}
					onPay={handlePayBooking}
					page={page}
					totalPages={totalPages}
					onPageChange={handlePageChange}
				/>
			) : (
				<EmptyState
					icon={ClipboardList}
					title={t('booking.noBookings')}
					description={t('booking.noBookingsDesc')}
					actionLabel={t('accommodations.browseAll')}
					actionTo="/accommodations"
				/>
			)}
			{questionWindow}
		</div>
	);
};

export default MyBookings;
