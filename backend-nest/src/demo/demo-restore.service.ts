import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { kyivDay } from '../common/calendar';
import { stayTotal } from '../common/money';
import { PrismaService } from '../prisma/prisma.service';
import { DemoService } from './demo.service';
import { findFreeStay, PRACTICE_BOOKINGS, PRACTICE_LISTING } from './practice-rows';

/** Brings the practice rows of the demo back, so that every day has something to approve. */
@Injectable()
export class DemoRestoreService {
	private readonly logger = new Logger(DemoRestoreService.name);

	constructor(
		private prisma: PrismaService,
		private demo: DemoService,
	) {}

	/** Never fails: a visitor signs in also when the practice rows are not restored. */
	async restoreOncePerDay(): Promise<void> {
		try {
			const guest = await this.demo.findAccount('CUSTOMER');
			await this.prisma.$transaction((tx) => this.restore(tx, guest.id));
		} catch (err: unknown) {
			this.logger.error(
				'Practice rows were not restored',
				err instanceof Error ? err.message : String(err),
			);
		}
	}

	private async restore(tx: Prisma.TransactionClient, guestId: number): Promise<void> {
		const now = new Date();
		const today = kyivDay(now);

		// Two sign-ins at once: the second one finds the row locked, gets nothing and does not wait
		const [last] = await tx.$queryRaw<{ restoredOn: Date | null }[]>`
			SELECT "restoredOn" FROM demo_restore WHERE id = 1 FOR UPDATE SKIP LOCKED`;
		if (!last || last.restoredOn?.getTime() === today.getTime()) {
			return;
		}

		await this.restoreListing(tx, guestId);
		await this.restoreBookings(tx, guestId, now, today);
		await tx.demoRestore.update({ where: { id: 1 }, data: { restoredOn: today } });
	}

	/** Only its status can have changed: the demo refuses every other change (`demo.service.ts`). */
	private async restoreListing(tx: Prisma.TransactionClient, guestId: number): Promise<void> {
		const { count } = await tx.accommodation.updateMany({
			where: { demoKind: 'PRACTICE' },
			data: { status: 'REQUIRES_VERIFICATION' },
		});
		if (count === 0) {
			await tx.accommodation.create({
				data: { ...PRACTICE_LISTING, demoKind: 'PRACTICE', userId: guestId },
			});
		}
	}

	private async restoreBookings(
		tx: Prisma.TransactionClient,
		guestId: number,
		now: Date,
		today: Date,
	): Promise<void> {
		// First the listings and then the bookings, as in `bookings.service.ts`: another order
		// could end in a deadlock. No new booking can take the dates until the end.
		const listings = await tx.$queryRaw<{ id: number; dailyRate: Prisma.Decimal }[]>`
			SELECT id, "dailyRate" FROM accommodations WHERE "demoKind" = 'SEED' ORDER BY id FOR UPDATE`;
		// Waits for a payment that is being created, so that the next query sees it
		await tx.$queryRaw`SELECT id FROM bookings WHERE "isPractice" ORDER BY id FOR UPDATE`;

		// A visitor may be on the Stripe page of it: it stays as an ordinary booking
		await tx.booking.updateMany({
			where: { isPractice: true, payment: { isNot: null } },
			data: { isPractice: false },
		});
		await tx.booking.deleteMany({ where: { isPractice: true } });

		const listingIds = listings.map(({ id }) => id);
		const rates = new Map(listings.map(({ id, dailyRate }) => [id, dailyRate]));
		const taken = await tx.booking.findMany({
			where: { accommodationId: { in: listingIds }, status: { not: 'CANCELED' } },
			select: { accommodationId: true, checkInDate: true, checkOutDate: true },
		});

		for (const [index, { status, firstDay }] of PRACTICE_BOOKINGS.entries()) {
			// Each one starts from its own listing, so that they do not all look the same
			const order = [...listingIds.slice(index), ...listingIds.slice(0, index)];
			const stay = findFreeStay(order, taken, today, firstDay);
			const dailyRate = stay && rates.get(stay.accommodationId);
			if (!dailyRate) {
				// Visitors can book everything for years: the other rows are restored all the same
				this.logger.warn(`No free dates for a practice booking: ${status}`);
				continue;
			}
			taken.push(stay);
			await tx.booking.create({
				data: {
					...stay,
					status,
					totalPrice: stayTotal(stay.checkInDate, stay.checkOutDate, dailyRate),
					userId: guestId,
					isPractice: true,
					// Lists are sorted by this field: equal values would mix the pages
					createdAt: new Date(now.getTime() - index),
				},
			});
		}
	}
}
