import { CreditCard } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { getAllPaymentsService } from '../../api/payments/paymentService';
import AccountList from '../../components/AccountList';
import PaymentRow from '../../components/payment/PaymentRow';
import { useListPage } from '../../hooks/useListPage';
import { useAppSelector } from '../../store/hooks';
import type { Payment } from '../../types';

const PAYMENTS_ON_PAGE = 5;
const FAILED = { load: 'Failed to fetch payments' };

const PaymentsList = () => {
	const { t } = useTranslation();
	const userId = useAppSelector((state) => state.auth.user?.id);

	const fetchPage = useCallback(
		async ({ page }: { page: number }, signal: AbortSignal) =>
			// Without the number a manager would get the payments of everybody
			userId === undefined
				? { content: [], totalPages: 0 }
				: getAllPaymentsService({ userId, page, size: PAYMENTS_ON_PAGE }, signal),
		[userId],
	);
	const list = useListPage<Payment>({ fetchPage, failed: FAILED });

	return (
		<AccountList
			list={list}
			title={t('payment.myPayments')}
			hasLowRows
			empty={{
				icon: CreditCard,
				title: t('payment.noPayments'),
				description: t('payment.noPaymentsDesc'),
			}}
		>
			{(payment) => <PaymentRow payment={payment} />}
		</AccountList>
	);
};

export default PaymentsList;
