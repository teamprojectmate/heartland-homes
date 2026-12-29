import type {
	Accommodation,
	Booking,
	BookingStatus,
	Payment,
	PaymentStatus,
	Prisma,
} from '@prisma/client';
import { addDays, nightsBetween } from '../common/calendar';

export const MAX_NIGHTS = 60;
export const MAX_DAYS_AHEAD = 365;

/** Every change that is not here is refused. */
export const NEXT_STATUSES: Record<BookingStatus, readonly BookingStatus[]> = {
	PENDING: ['CONFIRMED', 'CANCELED'],
	CONFIRMED: ['COMPLETED', 'CANCELED'],
	CANCELED: [],
	COMPLETED: [],
};

/** The page translates these texts, so a change here needs a change in its `apiErrors.json`. */
export const BOOKING_MESSAGES = {
	order: 'Check-out date must be after check-in date',
	past: 'Check-in date cannot be in the past',
	tooLong: `A booking cannot be longer than ${MAX_NIGHTS} nights`,
	tooFar: `Check-in date cannot be more than ${MAX_DAYS_AHEAD} days ahead`,
	datesAndStatus: 'Dates and status cannot be changed together',
	datesFixed: 'Dates can be changed only while the booking is waiting and has no payment',
	status: 'This change of the booking status is not allowed',
	tooLate: 'A booking can be changed or canceled only until the day before check-in',
	hasPayment: 'A booking with a payment cannot be deleted',
	cancelFirst: 'Cancel the booking before deleting it',
	payCompleted: 'Cannot pay for a completed booking',
	alreadyPaid: 'This booking is already paid',
	refunded: 'The payment for this booking was refunded',
	stayOver: 'Cannot pay for a stay that is over',
	notAvailable: 'Accommodation is not available for booking',
} as const;

type BookingToPay = Pick<Booking, 'status' | 'checkOutDate'> & {
	payment: Pick<Payment, 'status'> | null;
	accommodation: Pick<Accommodation, 'status'>;
};

type BookingWithPayment = Pick<Booking, 'status' | 'checkInDate'> & {
	payment: Pick<Payment, 'status'> | null;
};

/** Bookings that still wait for their guest, or have the guest inside. */
export const notOver = (today: Date): Prisma.BookingWhereInput => ({
	status: { in: ['PENDING', 'CONFIRMED'] },
	checkOutDate: { gt: today },
});

/** Each function returns the text of a refusal, or nothing when the change is allowed. */
export function refuseStay(checkIn: Date, checkOut: Date, today: Date): string | undefined {
	if (checkOut <= checkIn) {
		return BOOKING_MESSAGES.order;
	}
	if (checkIn < today) {
		return BOOKING_MESSAGES.past;
	}
	if (nightsBetween(checkIn, checkOut) > MAX_NIGHTS) {
		return BOOKING_MESSAGES.tooLong;
	}
	return checkIn > addDays(today, MAX_DAYS_AHEAD) ? BOOKING_MESSAGES.tooFar : undefined;
}

const isTooLate = (
	{ checkInDate }: Pick<Booking, 'checkInDate'>,
	isManager: boolean,
	today: Date,
): boolean => !isManager && checkInDate <= today;

export function refuseNewDates(
	booking: BookingWithPayment,
	isManager: boolean,
	today: Date,
): string | undefined {
	// Also a canceled payment fixes the dates: its Stripe page can still be open,
	// and the guest would pay the old price there for a longer stay
	if (booking.status !== 'PENDING' || booking.payment) {
		return BOOKING_MESSAGES.datesFixed;
	}
	// Otherwise a guest who is too late to cancel would move the dates first and cancel then
	return isTooLate(booking, isManager, today) ? BOOKING_MESSAGES.tooLate : undefined;
}

export function refuseStatus(
	booking: Pick<Booking, 'status' | 'checkInDate'>,
	next: BookingStatus,
	isManager: boolean,
	today: Date,
): string | undefined {
	if (!NEXT_STATUSES[booking.status].includes(next)) {
		return BOOKING_MESSAGES.status;
	}
	if (next !== 'CANCELED') {
		return undefined;
	}
	return isTooLate(booking, isManager, today) ? BOOKING_MESSAGES.tooLate : undefined;
}

/** The status of a payment right after its booking is canceled, before Stripe is asked. */
export function paymentAfterCancel({
	status,
	stripePaymentIntentId,
}: Pick<Payment, 'status' | 'stripePaymentIntentId'>): PaymentStatus {
	if (status === 'PENDING') {
		return 'CANCELED';
	}
	// Money of a wrong sum that is not back yet: from now on it waits for a refund like any other
	return status === 'FAILED' && stripePaymentIntentId ? 'PAID' : status;
}

export function refuseDelete(booking: BookingWithPayment, isManager: boolean): string | undefined {
	if (booking.payment) {
		return BOOKING_MESSAGES.hasPayment;
	}
	// Otherwise a guest who is too late to cancel would delete the booking instead
	return !isManager && booking.status !== 'CANCELED' ? BOOKING_MESSAGES.cancelFirst : undefined;
}

export function refusePayment(booking: BookingToPay, today: Date): string | undefined {
	if (booking.payment?.status === 'PAID') {
		return BOOKING_MESSAGES.alreadyPaid;
	}
	if (booking.payment?.status === 'REFUNDED') {
		return BOOKING_MESSAGES.refunded;
	}
	if (booking.status === 'COMPLETED') {
		return BOOKING_MESSAGES.payCompleted;
	}
	if (booking.checkOutDate <= today) {
		return BOOKING_MESSAGES.stayOver;
	}
	return booking.accommodation.status === 'REJECTED' ? BOOKING_MESSAGES.notAvailable : undefined;
}
