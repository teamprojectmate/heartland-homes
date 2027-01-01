import { CreditCard } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import EmptyState from '../../components/EmptyState';
import IconBadge from '../../components/IconBadge';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { TableSkeleton } from '../../components/skeletons';
import StatusBadge from '../../components/status/StatusBadge';
import { useCancellableLoad } from '../../hooks/useCancellableLoad';
import { useHeadingFocus } from '../../hooks/useHeadingFocus';
import { useListAddress } from '../../hooks/useListAddress';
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

	const { page, status, openPage, openStatus, openLastPage } = useListAddress(STATUSES);
	const { headingRef, goToHeading } = useHeadingFocus();
	const handlePageChange = (next: number) => {
		openPage(next);
		goToHeading();
	};

	const load = useCallback(() => {
		const request = dispatch(fetchAllPayments({ page, size: 5, status }));
		request.then((result) => {
			if (!fetchAllPayments.fulfilled.match(result)) return;
			// An old link can name a page that the list no longer has
			if (page > 0 && !result.payload.content?.length) openLastPage(result.payload.totalPages);
		});
		return request;
	}, [dispatch, page, status, openLastPage]);
	const reload = useCancellableLoad(load);

	const isPastEnd = page > 0 && payments.length === 0;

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
			<h1 ref={headingRef} tabIndex={-1} className="section-heading text-center">
				{t('admin.managePayments')}
			</h1>

			<div className="filter-bar mb-3 text-center">
				<select
					aria-label={t('admin.status')}
					value={status ?? ''}
					onChange={(e) => openStatus(e.target.value)}
				>
					<option value="">{t('admin.all')}</option>
					{STATUSES.map((known) => (
						<option key={known} value={known}>
							{getStatusLabel(known, t, 'payment').text}
						</option>
					))}
				</select>
			</div>

			<PageState
				isLoading={!loadError && (fetchStatus !== 'succeeded' || isPastEnd)}
				error={loadError}
				onRetry={reload}
				isEmpty={payments.length === 0}
				skeleton={<TableSkeleton rows={5} columns={5} />}
				empty={
					<EmptyState
						icon={CreditCard}
						title={status ? t('admin.noPaymentsWithStatus') : t('payment.noPayments')}
					/>
				}
			>
				<AdminTable columns={columns} data={payments} />
				<Pagination page={page} totalPages={totalPages} onPageChange={handlePageChange} />
			</PageState>
		</div>
	);
};

export default AdminPayments;
