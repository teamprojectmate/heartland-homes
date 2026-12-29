import { Injectable, Logger } from '@nestjs/common';
import type { Booking, Payment, Prisma } from '@prisma/client';
import { lockBooking } from '../bookings/lock-booking';
import { toKopiykas } from '../common/money';
import { PrismaService } from '../prisma/prisma.service';
import type { RefundState, StripePage } from './stripe-gateway.service';

type PaymentOfBooking = Payment & { booking: Pick<Booking, 'id' | 'status'> };

const isSameMoney = (page: StripePage, payment: Payment): boolean =>
	page.amount === toKopiykas(payment.amount) && page.currency === payment.currency;

/** Writes what Stripe reported about the money. Does not talk to Stripe. */
@Injectable()
export class PaymentRecordsService {
	private readonly logger = new Logger(PaymentRecordsService.name);

	constructor(private prisma: PrismaService) {}

	/** Says whether the money has to go back. */
	savePaid(page: StripePage): Promise<boolean> {
		return this.underLock(page.id, false, async (tx, payment) => {
			const { id, booking, status } = payment;
			const isCanceled = booking.status === 'CANCELED';
			const isRecorded = status === 'PAID' && !isCanceled;
			if (isRecorded || status === 'REFUNDED' || payment.refundFailedAt) {
				return false;
			}

			const stripePaymentIntentId = page.paymentIntentId;
			if (!isCanceled && !isSameMoney(page, payment)) {
				this.logger.error(
					`Payment #${id}: ${page.amount} ${page.currency} came instead of ${payment.amount} ${payment.currency}, ${stripePaymentIntentId}`,
				);
				// The page stays with it: no new one until the money is back
				await tx.payment.update({
					where: { id },
					data: { status: 'FAILED', stripePaymentIntentId },
				});
				return true;
			}

			await tx.payment.update({ where: { id }, data: { status: 'PAID', stripePaymentIntentId } });
			if (booking.status === 'PENDING') {
				await tx.booking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED' } });
			}
			this.logger.log(`Payment #${id} is paid, booking #${booking.id} was ${booking.status}`);
			return isCanceled;
		});
	}

	/** Stripe knows better when an open page closes, and the pages of the old API have no end time. */
	savePageEnd({ id: pageId, expiresAt }: StripePage): Promise<void> {
		return this.underLock(pageId, undefined, async (tx, { id }) => {
			await tx.payment.update({ where: { id }, data: { expiresAt } });
		});
	}

	saveRefund(pageId: string, state: RefundState): Promise<void> {
		return this.underLock(pageId, undefined, async (tx, payment) => {
			const { id, booking } = payment;
			this.logger.log(`Payment #${id}: the refund is ${state}, booking #${booking.id}`);
			if (state === 'none' || state === 'pending') {
				return;
			}
			if (state === 'failed') {
				this.logger.error(`Payment #${id}: the bank did not accept the refund`);
			}

			const data =
				booking.status === 'CANCELED'
					? this.refundOfCanceled(payment, state)
					: this.refundOfActive(payment, state);
			if (data) {
				await tx.payment.update({ where: { id }, data });
			}
		});
	}

	private refundOfCanceled(
		{ refundFailedAt }: Payment,
		state: 'succeeded' | 'failed',
	): Prisma.PaymentUpdateInput {
		return state === 'succeeded'
			? { status: 'REFUNDED', refundFailedAt: null }
			: { status: 'PAID', refundFailedAt: refundFailedAt ?? new Date() };
	}

	/** Only money of a wrong sum goes back while the booking is active: then the guest pays anew. */
	private refundOfActive(
		{ id, status }: Payment,
		state: 'succeeded' | 'failed',
	): Prisma.PaymentUpdateInput | undefined {
		if (status === 'PAID') {
			this.logger.warn(`Payment #${id} was refunded by hand, but its booking is active`);
			return undefined;
		}
		if (state === 'failed') {
			return undefined;
		}
		return {
			stripeSessionId: null,
			sessionUrl: null,
			expiresAt: null,
			stripePaymentIntentId: null,
		};
	}

	/** Reads the payment again under the lock of its booking. Its page may be forgotten by then. */
	private async underLock<T>(
		pageId: string,
		nothing: T,
		write: (tx: Prisma.TransactionClient, payment: PaymentOfBooking) => Promise<T>,
	): Promise<T> {
		const where = { stripeSessionId: pageId };
		const found = await this.prisma.payment.findUnique({ where });
		if (!found) {
			return nothing;
		}
		return this.prisma.$transaction(async (tx) => {
			await lockBooking(tx, found.bookingId);
			const payment = await tx.payment.findUnique({
				where,
				include: { booking: { select: { id: true, status: true } } },
			});
			return payment ? write(tx, payment) : nothing;
		});
	}
}
