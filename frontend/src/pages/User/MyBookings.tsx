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
import { useEnrichedBookings } from '../../hooks/useEnrichedBookings';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { cancelBooking, fetchMyBookings, setPage } from '../../store/slices/bookingsSlice';
import { fetchPaymentsByUser } from '../../store/slices/paymentsSlice';

import '../../styles/components/booking/_bookings.scss';
import '../../styles/components/_cards.scss';

const NO_NOTIFICATION = { message: '', type: '' };

const MyBookings = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const dispatch = useAppDispatch();
	const { isDemoManager } = useDemoRules();

	const [notification, setNotification] = useState(NO_NOTIFICATION);
	const clearNotification = useCallback(() => setNotification(NO_NOTIFICATION), []);

	const { isAuthenticated, user } = useAppSelector((state) => state.auth);
	const { bookings, status, loadError, page, totalPages } = useAppSelector(
		(state) => state.bookings,
	);
	const { payments } = useAppSelector((state) => state.payments);

	const enrichedBookings = useEnrichedBookings(
		bookings as unknown as import('../../types').Booking[],
		payments as unknown as import('../../types').Payment[],
	);

	useEffect(() => {
		if (!isAuthenticated) {
			navigate('/login');
			return;
		}

		if (user?.id) {
			dispatch(fetchPaymentsByUser({ userId: user.id, pageable: { page: 0, size: 50 } }));
		}
	}, [isAuthenticated, navigate, dispatch, user]);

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

	const handleCancelBooking = async (bookingId: number) => {
		try {
			await dispatch(cancelBooking(bookingId)).unwrap();
			setNotification({
				message: t('booking.cancelSuccess'),
				type: 'success',
			});
		} catch {
			setNotification({
				message: t('booking.cancelError'),
				type: 'danger',
			});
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

	const filteredBookings = enrichedBookings.filter((booking) => booking.status !== 'CANCELED');

	const hasActiveBookingsOnThisPage = filteredBookings.length > 0;

	return (
		<div className="container page">
			<h1 className="text-center">{t('booking.myBookings')}</h1>
			{notification.message && (
				<Notification
					message={notification.message}
					type={notification.type}
					onClose={clearNotification}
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
		</div>
	);
};

export default MyBookings;
