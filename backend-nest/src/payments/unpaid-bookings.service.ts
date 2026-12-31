import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { type Payment, Prisma } from '@prisma/client';
import { holdIsOver, paymentAfterCancel, takesNightsOf } from '../bookings/booking-rules';
import { MS_PER_MINUTE } from '../common/calendar';
import { describeError } from '../common/describe-error';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentRecordsService } from './payment-records.service';
import { type PaymentWithPage, SettlementService } from './settlement.service';

/** All questions to Stripe together: somebody waits for another answer meanwhile. */
const WAIT_MS = 3000;
const SILENCE_MS = MS_PER_MINUTE;
/** For what reads the bookings of all guests: the oldest first, the rest next time. */
const MAX_PAGES_OF_ALL_GUESTS = 5;

type UnpaidBooking = { id: number; payment: Payment | null };

/** Whether somebody could still have paid. Money of a wrong sum is known, and it pays for nothing. */
const hasPageToAsk = (payment: Payment | null): payment is PaymentWithPage =>
	Boolean(payment?.stripeSessionId && !payment.stripePaymentIntentId);

/**
 * Frees the dates of bookings that nobody has paid for in time. There is no scheduler, because
 * the server falls asleep: whoever reads or changes bookings comes here first.
 */
@Injectable()
export class UnpaidBookingsService {
	private readonly logger = new Logger(UnpaidBookingsService.name);
	private silentUntil = 0;

	constructor(
		private prisma: PrismaService,
		private settlement: SettlementService,
		private records: PaymentRecordsService,
	) {}

	/** Reads are many and open to everybody, so after a silence of Stripe they do not ask for a while. */
	async releaseForRead(scope: Prisma.BookingWhereInput): Promise<void> {
		await this.release(scope, this.isSilent ? 0 : undefined);
	}

	async releaseForManager(): Promise<void> {
		await this.release({}, this.isSilent ? 0 : MAX_PAGES_OF_ALL_GUESTS);
	}

	/** Only what can hide a listing from a search for these dates. */
	async releaseForSearch(checkIn: Date, checkOut: Date): Promise<void> {
		await this.release(
			takesNightsOf(checkIn, checkOut),
			this.isSilent ? 0 : MAX_PAGES_OF_ALL_GUESTS,
		);
	}

	/** Returns the bookings that it canceled. */
	releaseForChange(scope: Prisma.BookingWhereInput): Promise<number[]> {
		return this.release(scope);
	}

	private get isSilent(): boolean {
		return Date.now() < this.silentUntil;
	}

	private async release(scope: Prisma.BookingWhereInput, maxPages?: number): Promise<number[]> {
		const found = await this.prisma.booking.findMany({
			where: { AND: [scope, holdIsOver(new Date())] },
			select: { id: true, payment: true },
			orderBy: { id: 'asc' },
		});
		const toAsk = found
			.map(({ payment }) => payment)
			.filter(hasPageToAsk)
			.slice(0, maxPages);
		// Only these are locked: a parallel request skips a locked row, and its new booking is refused
		const canBeFree = found.filter(
			({ payment }) => !hasPageToAsk(payment) || toAsk.includes(payment),
		);
		if (canBeFree.length === 0) {
			return [];
		}

		const deadline = Date.now() + WAIT_MS;
		const closedPages = await this.findClosed(toAsk, deadline);
		const canceled = await this.cancel(
			canBeFree.map(({ id }) => id),
			closedPages,
		);

		const withMoney = canceled.filter(({ payment }) => payment?.stripePaymentIntentId);
		await this.beforeDeadline(
			withMoney.map(({ id }) => this.returnMoney(id)),
			deadline,
		);
		return canceled.map(({ id }) => id);
	}

	/** A question that is late goes on by itself: whatever it finds may be recorded at any moment. */
	private async findClosed(payments: PaymentWithPage[], deadline: number): Promise<string[]> {
		const closed: string[] = [];
		const questions = payments.map(async (payment) => {
			if (await this.isClosed(payment)) {
				closed.push(payment.stripeSessionId);
			}
		});
		if (!(await this.beforeDeadline(questions, deadline))) {
			this.silentUntil = Date.now() + SILENCE_MS;
		}
		return closed;
	}

	private async isClosed(payment: PaymentWithPage): Promise<boolean> {
		try {
			const page = await this.settlement.readPageOf(payment, {
				timeout: WAIT_MS,
				maxNetworkRetries: 0,
			});
			if (page.state === 'paid') {
				await this.settlement.settle(page);
			}
			if (page.state === 'open') {
				await this.records.savePageEnd(page);
			}
			return page.state === 'closed';
		} catch (error: unknown) {
			if (error instanceof BadGatewayException) {
				this.silentUntil = Date.now() + SILENCE_MS;
			} else {
				this.logger.error(`Payment #${payment.id} is not checked`, describeError(error));
			}
			return false;
		}
	}

	/** Reads everything again under the locks: somebody may have paid or confirmed meanwhile. */
	private cancel(ids: number[], closedPages: string[]) {
		return this.prisma.$transaction(async (tx) => {
			// A locked booking is being changed right now, by a payment or by another such request
			const locked = await tx.$queryRaw<{ id: number }[]>`
				SELECT id FROM bookings WHERE id IN (${Prisma.join(ids)})
				ORDER BY id FOR UPDATE SKIP LOCKED`;
			const overdue = await tx.booking.findMany({
				where: { AND: [{ id: { in: locked.map(({ id }) => id) } }, holdIsOver(new Date())] },
				select: { id: true, payment: true },
			});
			const unpaid = overdue.filter(
				({ payment }) => !hasPageToAsk(payment) || closedPages.includes(payment.stripeSessionId),
			);
			await this.saveCanceled(tx, unpaid);
			return unpaid;
		});
	}

	/** One request for all: there can be hundreds, and a transaction has only a few seconds. */
	private async saveCanceled(tx: Prisma.TransactionClient, unpaid: UnpaidBooking[]): Promise<void> {
		if (unpaid.length === 0) {
			return;
		}
		const ids = unpaid.map(({ id }) => id);
		await tx.booking.updateMany({ where: { id: { in: ids } }, data: { status: 'CANCELED' } });
		for (const status of ['CANCELED', 'PAID'] as const) {
			const changed = unpaid.filter(
				({ payment }) => payment && paymentAfterCancel(payment) === status,
			);
			await tx.payment.updateMany({
				where: { bookingId: { in: changed.map(({ id }) => id) } },
				data: { status },
			});
		}
		this.logger.log(`Not paid in time, the dates are free: bookings ${ids.join(', ')}`);
	}

	private async returnMoney(id: number): Promise<void> {
		try {
			await this.settlement.finishCancel(id);
		} catch (error: unknown) {
			this.logger.error(
				`Booking #${id} is canceled, its money is not returned`,
				describeError(error),
			);
		}
	}

	/** Says whether all of it was done in time. */
	private async beforeDeadline(work: Promise<void>[], deadline: number): Promise<boolean> {
		let timer: NodeJS.Timeout | undefined;
		const isLate = new Promise<boolean>((resolve) => {
			timer = setTimeout(() => resolve(false), deadline - Date.now());
		});
		try {
			return await Promise.race([Promise.all(work).then(() => true), isLate]);
		} finally {
			clearTimeout(timer);
		}
	}
}
