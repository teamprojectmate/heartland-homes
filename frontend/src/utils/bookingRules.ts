import { addDays, addMinutes } from 'date-fns';
import type { Booking, BookingStatus, Payment, PaymentStatus } from '../types';
import { firstBookedNightAfter, fromDateKey, toDateKey, toDayKey } from './bookingDates';

/** The API has the same limits and refuses by itself. */
export const MAX_NIGHTS = 60;
export const MAX_DAYS_AHEAD = 365;
export const MINUTES_TO_PAY = 30;

/** The API has the same table (`booking-rules.ts`) and refuses by itself. */
export const NEXT_STATUSES: Record<BookingStatus, readonly BookingStatus[]> = {
	PENDING: ['CONFIRMED', 'CANCELED'],
	CONFIRMED: ['COMPLETED', 'CANCELED'],
	CANCELED: [],
	COMPLETED: [],
};

/** The statuses that a manager cannot choose for this booking now. */
export const closedStatuses = ({ status }: Pick<Booking, 'status'>): BookingStatus[] =>
	(Object.keys(NEXT_STATUSES) as BookingStatus[]).filter(
		(next) => next !== status && !NEXT_STATUSES[status]?.includes(next),
	);

/** A confirmed stay that is over is a completed one for people, also before a manager marks it. */
export const shownStatus = (
	{ status, checkOutDate }: Pick<Booking, 'status' | 'checkOutDate'>,
	now: Date,
): BookingStatus =>
	status === 'CONFIRMED' && toDayKey(checkOutDate) <= kyivToday(now) ? 'COMPLETED' : status;

export type PaymentState = PaymentStatus | 'UNPAID' | 'WAITING_FOR_REFUND' | 'REFUND_FAILED';

/** The money of a canceled booking stays `PAID` until the bank confirms that it went back. */
export const paymentState = (
	payment: Pick<Payment, 'status' | 'refundFailedAt'> | null | undefined,
	bookingStatus: BookingStatus | undefined,
): PaymentState => {
	if (!payment) return 'UNPAID';
	if (payment.status !== 'PAID' || bookingStatus !== 'CANCELED') return payment.status;
	return payment.refundFailedAt ? 'REFUND_FAILED' : 'WAITING_FOR_REFUND';
};

/** The day in Kyiv, as on the server, not the visitor's day. */
export const kyivToday = (now: Date): string =>
	// Swedish dates are written as yyyy-MM-dd
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(now);

/**
 * An open Stripe page can still be paid after the first minutes, but a new one is not opened then.
 */
const payUntil = ({ createdAt, payment }: Pick<Booking, 'createdAt' | 'payment'>): Date => {
	const end = addMinutes(new Date(createdAt), MINUTES_TO_PAY);
	const hasPage = payment?.status !== 'FAILED' && payment?.sessionUrl && payment.expiresAt;
	const pageEnd = hasPage ? new Date(hasPage) : end;
	return pageEnd > end ? pageEnd : end;
};

export type BookingActions = {
	canPay: boolean;
	/** Only a booking that waits for its payment has a limit */
	payUntil: Date | null;
	canCancel: boolean;
	canRepeatRefund: boolean;
};

/** What the guest can do with a booking now. The API has the same rules and refuses by itself. */
export const bookingActions = (booking: Booking, now: Date): BookingActions => {
	const { status, payment } = booking;
	const today = kyivToday(now);
	const isActive = status === 'PENDING' || status === 'CONFIRMED';
	const canBePaid =
		isActive &&
		payment?.status !== 'PAID' &&
		payment?.status !== 'REFUNDED' &&
		toDayKey(booking.checkOutDate) > today &&
		booking.accommodation?.status !== 'REJECTED';
	const limit = canBePaid && status === 'PENDING' && !booking.isPractice ? payUntil(booking) : null;

	return {
		canPay: canBePaid && (!limit || now < limit),
		payUntil: limit,
		canCancel: isActive && toDayKey(booking.checkInDate) > today,
		canRepeatRefund: paymentState(payment, status) === 'WAITING_FOR_REFUND',
	};
};

/** The first and the last day of check-in. */
export const checkInLimits = (now: Date): { first: Date; last: Date } => {
	const first = fromDateKey(kyivToday(now));
	return { first, last: addDays(first, MAX_DAYS_AHEAD) };
};

/** Check-out may fall on the day another guest checks in, but not past it. */
export const lastCheckOut = (checkIn: Date, bookedNights: Date[]): Date => {
	const longest = addDays(checkIn, MAX_NIGHTS);
	const nextGuest = firstBookedNightAfter(checkIn, bookedNights);
	return nextGuest && nextGuest < longest ? nextGuest : longest;
};

/** Both days are written as yyyy-MM-dd. */
export const isPossibleCheckOut = (
	checkIn: string,
	checkOut: string,
	bookedNights: Date[] = [],
): boolean =>
	checkOut > checkIn && fromDateKey(checkOut) <= lastCheckOut(fromDateKey(checkIn), bookedNights);

/** Both days are written as yyyy-MM-dd. Without a check-out only the first night is looked at. */
export const isStayFree = (checkIn: string, checkOut: string, bookedNights: Date[]): boolean =>
	!checkIn ||
	!bookedNights.some((night) => {
		const day = toDateKey(night);
		return day === checkIn || (day > checkIn && day < checkOut);
	});
