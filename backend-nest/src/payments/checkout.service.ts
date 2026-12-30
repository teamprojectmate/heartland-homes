import {
	BadGatewayException,
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	Logger,
} from '@nestjs/common';
import type { Accommodation, Booking, Payment, Prisma, User } from '@prisma/client';
import { BOOKING_MESSAGES, isTimeToPayOver, refusePayment } from '../bookings/booking-rules';
import { lockBooking } from '../bookings/lock-booking';
import { kyivDay, MS_PER_MINUTE, nightsBetween } from '../common/calendar';
import { CURRENCY } from '../common/money';
import { PrismaService } from '../prisma/prisma.service';
import { type PaymentWithPage, SettlementService } from './settlement.service';
import { isStillRunning, StripeGateway, type StripePage } from './stripe-gateway.service';
import { UnpaidBookingsService } from './unpaid-bookings.service';

/** Stripe refuses less than 30 minutes, counted by its own clock when the request arrives. */
const SHORTEST_PAGE_MS = 31 * MS_PER_MINUTE;
const PAGE_MS = 35 * MS_PER_MINUTE;

type BookingToPay = Booking & {
	accommodation: Accommodation;
	user: Pick<User, 'email'>;
	payment: Payment | null;
};
type Attempt = { booking: BookingToPay; payment: Payment; expiresAt: Date };
type Start = Attempt | { openedBefore: PaymentWithPage };

const hasPage = (payment: Payment | null): payment is PaymentWithPage =>
	Boolean(payment?.stripeSessionId);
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
		private unpaid: UnpaidBookingsService,
	) {}

	async start(bookingId: number, userId: number): Promise<Payment> {
		const canceled = await this.unpaid.releaseForChange({ id: bookingId, userId });
		if (canceled.includes(bookingId)) {
			throw new ConflictException(BOOKING_MESSAGES.payTimeOver);
		}

		const first = await this.reserve(bookingId, userId);
		if (!('openedBefore' in first)) {
			return this.openPage(first);
		}

		// Without an answer it stops here: a new page next to an open one could take the money twice
		const page = await this.settlement.readPageOf(first.openedBefore);
		if (page.state === 'paid') {
			return this.refusePaid(first.openedBefore.id, page);
		}
		if (page.state === 'open') {
			return this.returnToPage(bookingId, userId, page);
		}

		const next = await this.reserve(bookingId, userId, page.id);
		if ('openedBefore' in next) {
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
			if (hasPage(before) && before.stripeSessionId !== closedPage) {
				return { openedBefore: before };
			}

			const running = this.runningAttempt(before);
			if (!running && isTimeToPayOver(booking, new Date())) {
				throw new ConflictException(BOOKING_MESSAGES.payTimeOver);
			}
			const expiresAt = running ?? new Date(Date.now() + PAGE_MS);
			const attempt = {
				amount: booking.totalPrice,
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
	private runningAttempt(before: Payment | null): Date | undefined {
		const saved = before?.stripeSessionId ? null : before?.expiresAt;
		return saved && saved.getTime() - Date.now() >= SHORTEST_PAGE_MS ? saved : undefined;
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
			throw new ForbiddenException('You can only pay for your own bookings');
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
}
