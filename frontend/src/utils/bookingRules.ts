import { addDays } from 'date-fns';
import type { Booking, BookingStatus } from '../types';
import { firstBookedNightAfter, fromDateKey } from './bookingDates';

/** The API has the same limits and refuses by itself. */
export const MAX_NIGHTS = 60;
export const MAX_DAYS_AHEAD = 365;

/** The API has the same table (`booking-rules.ts`) and refuses by itself. */
export const NEXT_STATUSES: Record<BookingStatus, readonly BookingStatus[]> = {
	PENDING: ['CONFIRMED', 'CANCELED'],
	CONFIRMED: ['COMPLETED', 'CANCELED'],
	CANCELED: [],
	COMPLETED: [],
};

/** The statuses that a manager cannot choose for this booking now. */
export const closedStatuses = ({
	status,
	payment,
}: Pick<Booking, 'status' | 'payment'>): BookingStatus[] => {
	const isPaid = payment?.status === 'PAID';
	const open = NEXT_STATUSES[status]?.filter((next) => !(isPaid && next === 'CANCELED'));
	return (Object.keys(NEXT_STATUSES) as BookingStatus[]).filter(
		(next) => next !== status && !open?.includes(next),
	);
};

/** The first and the last day of check-in. "Today" is the day in Kyiv, as on the server, not the visitor's day. */
export const checkInLimits = (now: Date): { first: Date; last: Date } => {
	// Swedish dates are written as yyyy-MM-dd
	const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(now);
	const first = fromDateKey(today);
	return { first, last: addDays(first, MAX_DAYS_AHEAD) };
};

/** Check-out may fall on the day another guest checks in, but not past it. */
export const lastCheckOut = (checkIn: Date, bookedNights: Date[]): Date => {
	const longest = addDays(checkIn, MAX_NIGHTS);
	const nextGuest = firstBookedNightAfter(checkIn, bookedNights);
	return nextGuest && nextGuest < longest ? nextGuest : longest;
};
