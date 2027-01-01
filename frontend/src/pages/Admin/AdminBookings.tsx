import { Info, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import ErrorState from '../../components/ErrorState';
import Notification from '../../components/Notification';
import StatusSelect from '../../components/selects/StatusSelect';
import { TableSkeleton } from '../../components/skeletons';
import StatusBadge from '../../components/status/StatusBadge';
import { useDemoRules } from '../../hooks/useDemoRules';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useQuestion } from '../../hooks/useQuestion';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
	deleteBooking,
	fetchBookings,
	updateBookingStatus,
} from '../../store/slices/bookingsSlice';
import type { Booking } from '../../types';
import { closedStatuses, paymentState } from '../../utils/bookingRules';
import { formatDay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { deleteBookingQuestion, statusQuestion } from '../../utils/questions';
import { localized } from '../../utils/translations';
import AdminBookingCard from './AdminBookingCard';
import AdminTable from './AdminTable';

import '../../styles/components/admin/_admin-bookings.scss';
import '../../styles/components/admin/_admin-tables.scss';

const AdminBookings = () => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const dispatch = useAppDispatch();
	const { bookings, status, loadError } = useAppSelector((state) => state.bookings);

	const isMobile = useIsMobile();
	const { isDemoManager, canSetBookingStatus } = useDemoRules();
	const { ask, questionWindow } = useQuestion();

	const load = useCallback(() => {
		dispatch(fetchBookings());
	}, [dispatch]);

	useEffect(load, [load]);

	const [actionError, setActionError] = useState<string | null>(null);

	// Mutation errors are shown as a notice — the table stays visible (state.loadError would replace it)
	const handleStatusChange = useCallback(
		async (booking: Booking, newStatus: string) => {
			const question = statusQuestion(booking, newStatus, t);
			if (question && !(await ask(question))) return;
			setActionError(null);
			const result = await dispatch(updateBookingStatus({ booking, status: newStatus }));
			if (updateBookingStatus.rejected.match(result)) {
				setActionError((result.payload as string | undefined) ?? t('admin.updateError'));
			}
		},
		[dispatch, t, ask],
	);

	const handleDelete = useCallback(
		async (booking: Booking) => {
			if (!(await ask(deleteBookingQuestion(booking, t)))) return;
			setActionError(null);
			const result = await dispatch(deleteBooking(booking.id));
			if (deleteBooking.rejected.match(result)) {
				setActionError(result.payload ?? t('booking.deleteError'));
			}
		},
		[dispatch, t, ask],
	);

	if (status === 'loading') return <TableSkeleton rows={5} columns={7} />;
	if (loadError) return <ErrorState message={loadError} onRetry={load} />;

	const columns = [
		{ key: 'id', label: 'ID' },
		{
			key: 'user',
			label: t('admin.user'),
			render: (b: Record<string, unknown>) => {
				const row = b as Booking;
				return row.user
					? `${row.user.firstName} ${row.user.lastName} (${row.user.email})`
					: row.userId;
			},
		},
		{
			key: 'accommodation',
			label: t('admin.accommodation'),
			render: (b: Record<string, unknown>) => {
				const row = b as Booking;
				return localized(row.accommodation?.name, row.accommodation?.nameUk, lang) || '—';
			},
		},
		{
			key: 'checkInDate',
			label: t('admin.checkIn'),
			render: (r: Record<string, unknown>) => formatDay((r as Booking).checkInDate),
		},
		{
			key: 'checkOutDate',
			label: t('admin.checkOut'),
			render: (r: Record<string, unknown>) => formatDay((r as Booking).checkOutDate),
		},
		{
			key: 'totalPrice',
			label: t('admin.price'),
			render: (b: Record<string, unknown>) => {
				const row = b as Booking;
				return formatMoney(row.totalPrice);
			},
		},
		{
			key: 'status',
			label: t('booking.bookingStatus'),
			render: (b: Record<string, unknown>) => {
				const row = b as Booking;
				if (!canSetBookingStatus(row)) return <StatusBadge status={row.status} />;
				return (
					<StatusSelect
						type="booking"
						value={row.status}
						onChange={(newStatus: string) => handleStatusChange(row, newStatus)}
						closedOptions={closedStatuses(row)}
					/>
				);
			},
		},
		{
			key: 'paymentStatus',
			label: t('booking.paymentStatus'),
			render: (b: Record<string, unknown>) => {
				const row = b as Booking;
				return <StatusBadge status={paymentState(row.payment, row.status)} context="payment" />;
			},
		},
	];

	return (
		<div className="admin-bookings container admin-page-container">
			<h1 className="section-heading text-center">{t('admin.manageBookings')}</h1>
			{actionError && (
				<Notification
					message={actionError}
					type="danger"
					onClose={() => setActionError(null)}
					scrollIntoView
				/>
			)}

			{isMobile ? (
				<div className="admin-bookings-cards">
					{bookings.map((booking) => (
						<AdminBookingCard
							key={booking.id}
							booking={booking}
							onStatusChange={handleStatusChange}
							onDelete={handleDelete}
						/>
					))}
				</div>
			) : (
				<AdminTable
					columns={columns}
					data={bookings}
					actions={(b: Record<string, unknown>) => (
						<div className="action-buttons">
							<Link
								to={`/admin/bookings/${b.id}`}
								className="btn-icon btn-secondary"
								title={t('common.details')}
							>
								<Info />
							</Link>
							{!isDemoManager && !b.payment && (
								<button
									type="button"
									className="btn-icon btn-danger"
									onClick={() => handleDelete(b as Booking)}
									title={t('admin.deleteBooking')}
								>
									<Trash2 />
								</button>
							)}
						</div>
					)}
				/>
			)}
			{questionWindow}
		</div>
	);
};

export default AdminBookings;
