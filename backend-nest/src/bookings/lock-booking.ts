import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

/**
 * Whoever changes a booking or its payment takes this lock first and reads both after it,
 * so the dates cannot change while a payment starts. A listing, if needed, is locked before it:
 * another order could end in a deadlock.
 */
export async function lockBooking(tx: Prisma.TransactionClient, id: number): Promise<void> {
	const rows = await tx.$queryRaw<unknown[]>`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
	if (rows.length === 0) {
		throw new NotFoundException('Booking not found');
	}
}
