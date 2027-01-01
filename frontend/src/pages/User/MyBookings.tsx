import { ClipboardList } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fetchMyBookings } from '../../api/bookings/bookingsService';
import AccountList from '../../components/AccountList';
import BookingCard from '../../components/booking/BookingCard';
import { useListPage } from '../../hooks/useListPage';
import type { Booking } from '../../types';

const BOOKINGS_ON_PAGE = 5;
const FAILED = { load: 'Failed to fetch my bookings' };

const fetchPage = ({ page }: { page: number }, signal: AbortSignal) =>
	fetchMyBookings({ page, size: BOOKINGS_ON_PAGE }, signal);

const MyBookings = () => {
	const { t } = useTranslation();
	const list = useListPage<Booking>({ fetchPage, failed: FAILED });

	return (
		<AccountList
			list={list}
			title={t('booking.myBookings')}
			empty={{
				icon: ClipboardList,
				title: t('booking.noBookings'),
				description: t('booking.noBookingsDesc'),
			}}
		>
			{(booking) => <BookingCard booking={booking} />}
		</AccountList>
	);
};

export default MyBookings;
