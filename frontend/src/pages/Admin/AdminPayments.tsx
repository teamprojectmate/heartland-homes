import { CreditCard } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ErrorState from '../../components/ErrorState';
import IconBadge from '../../components/IconBadge';
import Pagination from '../../components/Pagination';
import { TableSkeleton } from '../../components/skeletons';
import StatusBadge from '../../components/status/StatusBadge';
import AdminTable from '../../pages/Admin/AdminTable';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchAllPayments } from '../../store/slices/paymentsSlice';
import type { Payment, PaymentStatus } from '../../types';
import { paymentState } from '../../utils/bookingRules';
import { formatMoney } from '../../utils/formatMoney';
import { getStatusLabel } from '../../utils/statusLabels';

import '../../styles/components/admin/_admin-tables.scss';

const STATUSES: PaymentStatus[] = ['PENDING', 'PAID', 'REFUNDED', 'FAILED', 'CANCELED'];

const AdminPayments = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const { payments, fetchStatus, loadError, totalPages } = useAppSelector(
		(state) => state.payments,
	);

	const [statusFilter, setStatusFilter] = useState('');
	const [page, setPage] = useState(0);

	const load = useCallback(() => {
		dispatch(fetchAllPayments({ page, size: 5, status: statusFilter || undefined }));
	}, [dispatch, page, statusFilter]);

	useEffect(load, [load]);

	if (fetchStatus === 'loading') return <TableSkeleton rows={5} columns={5} />;
	if (loadError) return <ErrorState message={loadError} onRetry={load} />;

	const columns = [
		{ key: 'id', label: 'ID' },
		{ key: 'bookingId', label: t('admin.bookingId') },
		{
			key: 'amount',
			label: t('admin.amount'),
			render: (p: Record<string, unknown>) => formatMoney(p.amount as number),
		},
		{
			key: 'paymentType',
			label: t('admin.type'),
			render: () => <IconBadge icon={CreditCard}>{t('payment.typePayment')}</IconBadge>,
		},
		{
			key: 'status',
			label: t('admin.status'),
			render: (p: Record<string, unknown>) => (
				<StatusBadge
					status={paymentState(p as Payment, (p as Payment).booking?.status)}
					context="payment"
				/>
			),
		},
	];

	return (
		<div className="admin-payments container admin-page-container">
			<h1 className="section-heading text-center">{t('admin.managePayments')}</h1>

			<div className="filter-bar mb-3 text-center">
				<select
					value={statusFilter}
					onChange={(e) => {
						setPage(0);
						setStatusFilter(e.target.value);
					}}
				>
					<option value="">{t('admin.all')}</option>
					{STATUSES.map((status) => (
						<option key={status} value={status}>
							{getStatusLabel(status, t, 'payment').text}
						</option>
					))}
				</select>
			</div>

			<AdminTable columns={columns} data={payments} />

			<Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
		</div>
	);
};

export default AdminPayments;
