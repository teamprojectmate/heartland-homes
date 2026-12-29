import type { Booking, BookingStatus } from '../types';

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
