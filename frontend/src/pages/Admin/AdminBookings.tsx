import { ClipboardList } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { fetchBookings, updateBookingStatus } from '../../api/bookings/bookingsService';
import StatusSelect from '../../components/selects/StatusSelect';
import StatusBadge from '../../components/status/StatusBadge';
import { useDemoRules } from '../../hooks/useDemoRules';
import { PAGE_SIZE, useListPage } from '../../hooks/useListPage';
import { useListState } from '../../hooks/useListPath';
import { useQuestion } from '../../hooks/useQuestion';
import type { Booking, BookingStatus } from '../../types';
import { closedStatuses, NEXT_STATUSES, paymentState, shownStatus } from '../../utils/bookingRules';
import { formatStay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { statusQuestion } from '../../utils/questions';
import { localized } from '../../utils/translations';
import AdminList from './AdminList';
import type { Column } from './AdminTable';

const STATUSES: BookingStatus[] = ['PENDING', 'CONFIRMED', 'CANCELED', 'COMPLETED'];
const FAILED = {
	load: 'Failed to fetch bookings',
	action: 'Failed to update booking status',
};

const fetchPage = (query: { page: number; status?: BookingStatus }, signal: AbortSignal) =>
	fetchBookings({ ...query, size: PAGE_SIZE }, signal);

const Guest = ({ booking: { user, userId } }: { booking: Booking }) =>
	user ? (
		<>
			{user.firstName} {user.lastName}
			<div className="note">{user.email}</div>
		</>
	) : (
		(userId ?? '—')
	);

const AdminBookings = () => {
	const { t, i18n } = useTranslation();
	const { canSetBookingStatus } = useDemoRules();
	const { ask, questionWindow } = useQuestion();
	const list = useListPage<Booking, BookingStatus>({
		fetchPage,
		failed: FAILED,
		statuses: STATUSES,
	});
	const listState = useListState();

	const handleStatusChange = async (booking: Booking, next: string) => {
		const question = statusQuestion(booking, next, t);
		if (question && !(await ask(question))) return;
		list.change(booking.id, () => updateBookingStatus(booking.id, next));
	};

	const renderStatus = (booking: Booking) => {
		const status = shownStatus(booking, new Date());
		// Nothing follows these two
		const isOver = NEXT_STATUSES[status]?.length === 0;
		if (isOver || !canSetBookingStatus(booking)) return <StatusBadge status={status} />;
		return (
			<StatusSelect
				type="booking"
				label={t('admin.statusOf', { name: `№${booking.id}` })}
				value={status}
				onChange={(next) => handleStatusChange(booking, next)}
				closedOptions={closedStatuses(booking)}
			/>
		);
	};

	const columns: Column<Booking>[] = [
		{ key: 'id', label: t('admin.number'), render: ({ id }) => id },
		{
			key: 'user',
			label: t('admin.guest'),
			kind: 'long',
			render: (booking) => <Guest booking={booking} />,
		},
		{
			key: 'accommodation',
			label: t('admin.accommodation'),
			kind: 'title',
			render: ({ accommodation }) =>
				localized(accommodation?.name, accommodation?.nameUk, i18n.language) || '—',
		},
		{
			key: 'dates',
			label: t('booking.dates'),
			render: ({ checkInDate, checkOutDate }) => formatStay(checkInDate, checkOutDate),
		},
		{
			key: 'totalPrice',
			label: t('admin.amount'),
			kind: 'number',
			render: ({ totalPrice }) => formatMoney(totalPrice),
		},
		{ key: 'status', label: t('admin.booking'), render: renderStatus },
		{
			key: 'payment',
			label: t('booking.payment'),
			render: ({ payment, status }) => (
				<StatusBadge status={paymentState(payment, status)} context="payment" />
			),
		},
	];

	return (
		<>
			<AdminList
				list={list}
				title={t('admin.bookings')}
				columns={columns}
				filter={{ statuses: STATUSES, context: 'booking' }}
				empty={{ icon: ClipboardList, title: t('booking.noBookings') }}
				isWide
				actions={({ id }) => (
					<Link to={`/admin/bookings/${id}`} state={listState} className="btn-outline">
						{t('common.details')}
					</Link>
				)}
			/>
			{questionWindow}
		</>
	);
};

export default AdminBookings;
