import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { kyivDay } from '../common/calendar';
import { describeError } from '../common/describe-error';
import { stayTotal } from '../common/money';
import { PrismaService } from '../prisma/prisma.service';
import { DemoService } from './demo.service';
import {
	findFreeStay,
	PRACTICE_BOOKINGS,
	PRACTICE_GUESTS,
	PRACTICE_LISTING,
} from './practice-rows';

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
			this.logger.error('Practice rows were not restored', describeError(err));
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

		// A sign-in must not wait long for somebody's change of a row: the next one tries again
		await tx.$executeRaw`SET LOCAL lock_timeout = '3s'`;
		await this.restoreListing(tx, guestId);
		await this.deleteListingsOfVisitors(tx);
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

	/** Everybody uses the same accounts, so what one visitor adds is shown to all the next ones. */
	private async deleteListingsOfVisitors(tx: Prisma.TransactionClient): Promise<void> {
		// The lock that a new booking also takes: a delete would take the booking with it
		const added = await tx.$queryRaw<{ id: number }[]>`
			SELECT a.id FROM accommodations a JOIN users u ON u.id = a."userId"
			WHERE u."isDemo" AND a."demoKind" IS NULL AND a.status <> 'PERMITTED'
			ORDER BY a.id FOR UPDATE OF a`;
		await tx.accommodation.deleteMany({
			where: { id: { in: added.map(({ id }) => id) }, bookings: { none: {} } },
		});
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

		// The demo manager can confirm or complete a stay that is not paid. As an ordinary booking it
		// would hold its dates forever, so it waits for the payment like any other
		await tx.booking.updateMany({
			where: {
				isPractice: true,
				status: { in: ['CONFIRMED', 'COMPLETED'] },
				payment: { status: { notIn: ['PAID', 'REFUNDED'] } },
			},
			data: { status: 'PENDING' },
		});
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
					guests: PRACTICE_GUESTS,
					userId: guestId,
					isPractice: true,
					// Lists are sorted by this field: equal values would mix the pages
					createdAt: new Date(now.getTime() - index),
				},
			});
		}
	}
}
