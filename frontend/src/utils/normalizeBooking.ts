/** A paid booking that is still PENDING counts as CONFIRMED; one without a status is UNKNOWN. */
export const normalizeBooking = (booking: Record<string, unknown> | null) => {
	if (!booking) return null;

	let fixedStatus = ((booking.status as string) || '').toUpperCase() || 'UNKNOWN';

	if (
		(booking.payment as Record<string, unknown>)?.status === 'PAID' &&
		fixedStatus === 'PENDING'
	) {
		fixedStatus = 'CONFIRMED';
	}

	return { ...booking, status: fixedStatus } as Record<string, unknown> & { status: string };
};
