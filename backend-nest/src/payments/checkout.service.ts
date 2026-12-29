import {
	BadGatewayException,
	BadRequestException,
	ConflictException,
	Injectable,
	Logger,
} from '@nestjs/common';
import type { Accommodation, Booking, Payment, Prisma, User } from '@prisma/client';
import { refusePayment } from '../bookings/booking-rules';
import { lockBooking } from '../bookings/lock-booking';
import { kyivDay, nightsBetween } from '../common/calendar';
import { CURRENCY, stayTotal } from '../common/money';
import { PrismaService } from '../prisma/prisma.service';
import { SettlementService } from './settlement.service';
import { isStillRunning, StripeGateway, type StripePage } from './stripe-gateway.service';

const MS_PER_MINUTE = 60_000;
/** Stripe refuses less than 30 minutes, counted by its own clock when the request arrives. */
const SHORTEST_PAGE_MS = 31 * MS_PER_MINUTE;
const PAGE_MS = 35 * MS_PER_MINUTE;

type BookingToPay = Booking & {
	accommodation: Accommodation;
	user: Pick<User, 'email'>;
	payment: Payment | null;
};
type Attempt = { booking: BookingToPay; payment: Payment; expiresAt: Date };
type Start = Attempt | { openedPage: string; paymentId: number };

const textOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Keeps one Stripe page per payment. The database is changed under the lock of the booking,
 * and Stripe is asked outside of it: a slow answer must not hold everybody else.
 */
@Injectable()
export class CheckoutService {
	private readonly logger = new Logger(CheckoutService.name);

	constructor(
		private prisma: PrismaService,
		private stripe: StripeGateway,
		private settlement: SettlementService,
	) {}

	async start(bookingId: number, userId: number): Promise<Payment> {
		const first = await this.reserve(bookingId, userId);
		if (!('openedPage' in first)) {
			return this.openPage(first);
		}

		// Without an answer it stops here: a new page next to an open one could take the money twice
		const page = await this.settlement.readPage(first.openedPage);
		if (page.state === 'paid') {
			return this.refusePaid(first.paymentId, page);
		}
		if (page.state === 'open') {
			return this.returnToPage(bookingId, userId, page);
		}

		const next = await this.reserve(bookingId, userId, page.id);
		if ('openedPage' in next) {
			throw this.tryAgain();
		}
		return this.openPage(next);
	}

	/** Money of a wrong sum goes back, and then the guest may try again. */
	private async refusePaid(id: number, page: StripePage): Promise<never> {
		const refund = await this.settlement.settle(page);
		if (refund === 'failed') {
			throw new ConflictException(
				'The bank did not accept the refund of the last payment. This booking cannot be paid again',
			);
		}
		const { status } = await this.prisma.payment.findUniqueOrThrow({ where: { id } });
		throw status === 'PAID'
			? new ConflictException('This booking is already paid')
			: this.tryAgain();
	}

	/** Saves the end time of a new page, or names the page that was opened before. */
	private reserve(bookingId: number, userId: number, closedPage?: string): Promise<Start> {
		return this.prisma.$transaction(async (tx) => {
			const booking = await this.lockForPayment(tx, bookingId, userId);
			const before = booking.payment;
			if (before?.stripeSessionId && before.stripeSessionId !== closedPage) {
				return { openedPage: before.stripeSessionId, paymentId: before.id };
			}

			const expiresAt = this.endTime(before);
			const attempt = {
				amount: await this.savedTotal(tx, booking),
				status: 'PENDING',
				expiresAt,
				stripeSessionId: null,
				sessionUrl: null,
			} as const;
			const payment = before
				? await tx.payment.update({ where: { id: before.id }, data: attempt })
				: await tx.payment.create({ data: { bookingId, currency: CURRENCY, ...attempt } });
			return { booking, payment, expiresAt };
		});
	}

	/** A second click repeats the end time of the first one, so Stripe gives both the same page. */
	private endTime(before: Payment | null): Date {
		const now = Date.now();
		const saved = before?.stripeSessionId ? null : before?.expiresAt;
		if (saved && saved.getTime() - now >= SHORTEST_PAGE_MS) {
			return saved;
		}
		return new Date(now + PAGE_MS);
	}

	private async lockForPayment(
		tx: Prisma.TransactionClient,
		bookingId: number,
		userId: number,
	): Promise<BookingToPay> {
		await lockBooking(tx, bookingId);
		const booking = await tx.booking.findUniqueOrThrow({
			where: { id: bookingId },
			include: { accommodation: true, payment: true, user: { select: { email: true } } },
		});

		if (booking.userId !== userId) {
			throw new BadRequestException('You can only pay for your own bookings');
		}
		if (booking.status === 'CANCELED') {
			throw new BadRequestException('Cannot pay for a canceled booking');
		}
		const refusal = refusePayment(booking, kyivDay(new Date()));
		if (refusal) {
			throw new ConflictException(refusal);
		}
		return booking;
	}

	private async openPage(attempt: Attempt): Promise<Payment> {
		const { booking, payment, expiresAt } = attempt;
		if (!this.stripe.isConfigured) {
			return payment;
		}

		const nights = nightsBetween(booking.checkInDate, booking.checkOutDate);
		let page: StripePage;
		try {
			page = await this.stripe.openPage({
				paymentId: payment.id,
				bookingId: booking.id,
				amount: payment.amount,
				expiresAt,
				email: booking.user.email,
				name: booking.accommodation.name,
				description: `${nights} night(s) in ${booking.accommodation.city}`,
			});
		} catch (error: unknown) {
			if (isStillRunning(error)) {
				throw this.tryAgain();
			}
			this.logger.error(`No Stripe page for payment #${payment.id}`, textOf(error));
			await this.forgetAttempt(attempt);
			throw this.unavailable();
		}

		const saved = await this.savePage(attempt, page);
		if (!saved) {
			await this.closePage(page.id);
			throw this.tryAgain();
		}
		this.logger.log(`Payment #${payment.id}: page opened for booking #${booking.id}`);
		return saved;
	}

	/** Nothing is saved when the booking was canceled, or this attempt was given up, meanwhile. */
	private savePage({ booking, payment, expiresAt }: Attempt, page: StripePage) {
		return this.prisma.$transaction(async (tx) => {
			await lockBooking(tx, booking.id);
			const current = await tx.payment.findUniqueOrThrow({
				where: { id: payment.id },
				include: { booking: { select: { status: true } } },
			});
			const isWaiting = current.status === 'PENDING' && current.booking.status !== 'CANCELED';
			// The other click may have saved this very page, and the guest may be on it already
			const isSamePage = current.stripeSessionId === page.id;
			const isSameAttempt = current.expiresAt?.getTime() === expiresAt.getTime();
			if (!isWaiting || !(isSamePage || isSameAttempt)) {
				await this.forgetEndTime(tx, payment.id, expiresAt);
				return null;
			}
			return tx.payment.update({
				where: { id: payment.id },
				data: { stripeSessionId: page.id, sessionUrl: page.url },
			});
		});
	}

	private async forgetAttempt({ booking, payment, expiresAt }: Attempt): Promise<void> {
		await this.prisma.$transaction(async (tx) => {
			await lockBooking(tx, booking.id);
			await tx.payment.updateMany({
				where: { id: payment.id, expiresAt, stripeSessionId: null, status: 'PENDING' },
				data: { status: 'FAILED' },
			});
			await this.forgetEndTime(tx, payment.id, expiresAt);
		});
	}

	/**
	 * Stripe repeats its saved answer, an error or a closed page, for the same key,
	 * and the key is made of this time.
	 */
	private forgetEndTime(tx: Prisma.TransactionClient, id: number, expiresAt: Date) {
		return tx.payment.updateMany({
			where: { id, expiresAt, stripeSessionId: null },
			data: { expiresAt: null },
		});
	}

	/** The payment waits again, whatever it was after the last try. */
	private returnToPage(bookingId: number, userId: number, page: StripePage): Promise<Payment> {
		return this.prisma.$transaction(async (tx) => {
			const { payment } = await this.lockForPayment(tx, bookingId, userId);
			if (payment?.stripeSessionId !== page.id) {
				throw this.tryAgain();
			}
			return tx.payment.update({
				where: { id: payment.id },
				data: { status: 'PENDING', sessionUrl: page.url, expiresAt: page.expiresAt },
			});
		});
	}

	private async closePage(id: string): Promise<void> {
		try {
			await this.stripe.closePage(id);
		} catch (error: unknown) {
			this.logger.error(`The page ${id} is not closed`, textOf(error));
		}
	}

	private tryAgain(): ConflictException {
		return new ConflictException('The payment page is not ready, please try again in a moment');
	}

	private unavailable(): BadGatewayException {
		return new BadGatewayException('Payment service temporarily unavailable');
	}

	/** Empty only in a booking that the previous version of the API made: it is filled here. */
	private async savedTotal(
		tx: Prisma.TransactionClient,
		booking: BookingToPay,
	): Promise<Prisma.Decimal> {
		if (booking.totalPrice) {
			return booking.totalPrice;
		}
		const { id, checkInDate, checkOutDate, accommodation } = booking;
		const totalPrice = stayTotal(checkInDate, checkOutDate, accommodation.dailyRate);
		await tx.booking.update({ where: { id }, data: { totalPrice } });
		return totalPrice;
	}
}
