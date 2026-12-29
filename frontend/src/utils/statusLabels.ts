import type { TFunction } from 'i18next';
import type { PaymentState } from './bookingRules';

// Booking status config (className only, text via i18n)
const bookingStatusKeys = {
	PENDING: { i18nKey: 'status.pendingConfirmation', className: 'badge-status-pending' },
	CONFIRMED: { i18nKey: 'status.confirmed', className: 'badge-status-confirmed' },
	CANCELED: { i18nKey: 'status.cancelled', className: 'badge-status-canceled' },
	COMPLETED: { i18nKey: 'status.completed', className: 'badge-status-completed' },
};

// Accommodation status config
const accommodationStatusKeys = {
	REQUIRES_VERIFICATION: {
		i18nKey: 'status.requiresVerification',
		className: 'badge-status-requires-verification',
	},
	PERMITTED: { i18nKey: 'status.permitted', className: 'badge-status-permitted' },
	REJECTED: { i18nKey: 'status.rejected', className: 'badge-status-rejected' },
};

// Payment status config
const paymentStatusKeys: Record<PaymentState, { i18nKey: string; className: string }> = {
	UNPAID: { i18nKey: 'status.unpaid', className: 'badge-status-unknown' },
	PENDING: { i18nKey: 'status.awaitingPayment', className: 'badge-status-pending' },
	PAID: { i18nKey: 'status.paid', className: 'badge-status-paid' },
	FAILED: { i18nKey: 'status.paymentFailed', className: 'badge-status-failed' },
	CANCELED: { i18nKey: 'status.cancelled', className: 'badge-status-canceled' },
	WAITING_FOR_REFUND: { i18nKey: 'status.waitingForRefund', className: 'badge-status-pending' },
	REFUND_FAILED: { i18nKey: 'status.refundFailed', className: 'badge-status-failed' },
	REFUNDED: { i18nKey: 'status.refunded', className: 'badge-status-refunded' },
};

// Booking-specific status keys (booking PENDING ≠ payment PENDING)
const bookingSpecificKeys = {
	...bookingStatusKeys,
	...accommodationStatusKeys,
};

// Payment-specific status keys
const paymentSpecificKeys = {
	...paymentStatusKeys,
	...accommodationStatusKeys,
};

// Resolved label helpers that accept t function
export const getBookingStatusLabels = (t: TFunction) =>
	Object.fromEntries(
		Object.entries(bookingStatusKeys).map(([key, val]) => [
			key,
			{ text: t(val.i18nKey), className: val.className },
		]),
	);

export const getAccommodationStatusLabels = (t: TFunction) =>
	Object.fromEntries(
		Object.entries(accommodationStatusKeys).map(([key, val]) => [
			key,
			{ text: t(val.i18nKey), className: val.className },
		]),
	);

export const getStatusLabel = (
	status: string,
	t: TFunction,
	context: 'booking' | 'payment' | 'accommodation' = 'booking',
): { text: string; className: string } => {
	const keys =
		context === 'payment'
			? paymentSpecificKeys
			: context === 'accommodation'
				? accommodationStatusKeys
				: bookingSpecificKeys;
	const config = (keys as Record<string, { i18nKey: string; className: string }>)[status];
	if (!config) return { text: status, className: 'badge-status-unknown' };
	return { text: t(config.i18nKey), className: config.className };
};
