import { CreditCard } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getAllPaymentsService } from '../../api/payments/paymentService';
import StatusBadge from '../../components/status/StatusBadge';
import { useListPage } from '../../hooks/useListPage';
import { useListState } from '../../hooks/useListPath';
import type { Payment, PaymentStatus } from '../../types';
import { paymentState } from '../../utils/bookingRules';
import { formatDate } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { localized } from '../../utils/translations';
import AdminList from './AdminList';
import type { Column } from './AdminTable';

const STATUSES: PaymentStatus[] = ['PENDING', 'PAID', 'REFUNDED', 'FAILED', 'CANCELED'];
const PAYMENTS_ON_PAGE = 5;
const FAILED = { load: 'Failed to fetch payments' };

const fetchPage = (query: { page: number; status?: PaymentStatus }, signal: AbortSignal) =>
	getAllPaymentsService({ ...query, size: PAYMENTS_ON_PAGE }, signal);

const AdminPayments = () => {
	const { t, i18n } = useTranslation();
	const list = useListPage<Payment, PaymentStatus>({
		fetchPage,
		failed: FAILED,
		statuses: STATUSES,
	});
	const listState = useListState();

	const columns: Column<Payment>[] = [
		{ key: 'id', label: t('admin.number'), render: ({ id }) => id },
		{
			key: 'booking',
			label: t('admin.booking'),
			render: ({ bookingId }) => (
				<Link to={`/admin/bookings/${bookingId}`} state={listState}>
					№{bookingId}
				</Link>
			),
		},
		{
			key: 'accommodation',
			label: t('admin.accommodation'),
			kind: 'title',
			render: ({ booking }) =>
				localized(booking?.accommodation?.name, booking?.accommodation?.nameUk, i18n.language) ||
				'—',
		},
		{ key: 'date', label: t('admin.date'), render: ({ createdAt }) => formatDate(createdAt) },
		{
			key: 'amount',
			label: t('admin.amount'),
			kind: 'number',
			render: ({ amount }) => formatMoney(amount),
		},
		{
			key: 'status',
			label: t('admin.status'),
			render: (payment) => (
				<StatusBadge status={paymentState(payment, payment.booking?.status)} context="payment" />
			),
		},
	];

	return (
		<AdminList
			list={list}
			title={t('admin.payments')}
			columns={columns}
			filter={{ statuses: STATUSES, context: 'payment' }}
			empty={{ icon: CreditCard, title: t('payment.noPayments') }}
		/>
	);
};

export default AdminPayments;
