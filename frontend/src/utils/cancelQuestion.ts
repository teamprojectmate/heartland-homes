import type { TFunction } from 'i18next';
import type { Booking } from '../types';
import { formatMoney } from './formatMoney';

/** Names the sum that comes back when the booking is paid. */
export const confirmCancel = ({ payment }: Pick<Booking, 'payment'>, t: TFunction): boolean =>
	window.confirm(
		payment?.status === 'PAID'
			? t('booking.cancelPaidConfirm', { amount: formatMoney(payment.amount) })
			: t('booking.cancelConfirm'),
	);

/** A manager is asked only when the change moves money. */
export const confirmStatus = (booking: Booking, next: string, t: TFunction): boolean =>
	next !== 'CANCELED' || booking.payment?.status !== 'PAID' || confirmCancel(booking, t);
