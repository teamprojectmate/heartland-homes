import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import type { BookingStatus, Payment } from '@prisma/client';
import { MS_PER_MINUTE } from '../common/calendar';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentRecordsService } from './payment-records.service';
import {
	isUnknown,
	type RefundState,
	type RequestLimits,
	StripeGateway,
	type StripePage,
} from './stripe-gateway.service';

/** So long live the pages of the previous version of the API, which saved no end time. */
const OLD_PAGE_MS = 24 * 60 * MS_PER_MINUTE;

export type PaymentWithPage = Payment & { stripeSessionId: string };
type PageOfPayment = StripePage | { id: string; state: 'closed' };

/** Money that is already recorded has to come back, so its page is never forgotten. */
const isPageOver = ({ expiresAt, updatedAt, stripePaymentIntentId }: Payment): boolean => {
	const end = expiresAt?.getTime() ?? updatedAt.getTime() + OLD_PAGE_MS;
	return !stripePaymentIntentId && end <= Date.now();
};

/**
 * Brings a payment to what its booking needs: paid money is recorded, and money of a canceled
 * booking goes back. Every way here may be repeated, also at the same moment.
 */
@Injectable()
export class SettlementService {
	private readonly logger = new Logger(SettlementService.name);

	constructor(
		private prisma: PrismaService,
		private stripe: StripeGateway,
		private records: PaymentRecordsService,
	) {}

	/** The page of a payment that still waits for money. */
	readPageOf(payment: PaymentWithPage, limits?: RequestLimits): Promise<PageOfPayment> {
		const { id, stripeSessionId } = payment;
		return this.ask(`the page ${stripeSessionId}`, async () => {
			try {
				return await this.stripe.readPage(stripeSessionId, limits);
			} catch (error: unknown) {
				// Without an end such a page would hold the dates and refuse «Pay» forever
				if (!isUnknown(error) || !isPageOver(payment)) {
					throw error;
				}
				this.logger.error(
					`Payment #${id}: Stripe does not know the page ${stripeSessionId}, it counts as closed. Look for money on it in the previous account`,
				);
				return { id: stripeSessionId, state: 'closed' };
			}
		});
	}

	/** Says how the refund went, if the money had to go back. */
	async settle(page: StripePage): Promise<RefundState> {
		if (page.state !== 'paid') {
			return 'none';
		}
		const isRefundNeeded = await this.records.savePaid(page);
		return isRefundNeeded ? this.refund(page) : 'none';
	}

	/** Stripe reported a finished page. The same Stripe account may serve another copy of the site. */
	async pageReported(pageId: string): Promise<void> {
		const payment = await this.prisma.payment.findUnique({ where: { stripeSessionId: pageId } });
		if (!payment) {
			this.logger.warn(`The page ${pageId} is not ours`);
			return;
		}
		// Events come late and in the format of another version: the page tells how it is now
		await this.settle(await this.readPage(pageId));
	}

	async refundReported(paymentIntentId: string): Promise<void> {
		const payment = await this.prisma.payment.findUnique({
			where: { stripePaymentIntentId: paymentIntentId },
		});
		if (!payment?.stripeSessionId) {
			this.logger.warn(`The refund of ${paymentIntentId} is not ours`);
			return;
		}
		const page = await this.readPage(payment.stripeSessionId);
		await this.records.saveRefund(page.id, await this.readRefund(paymentIntentId, page));
	}

	/** Asks Stripe only when its answer can change something. */
	async check(payment: Payment, bookingStatus: BookingStatus): Promise<void> {
		const isOver = payment.status === 'REFUNDED' || payment.refundFailedAt !== null;
		const isPaid = payment.status === 'PAID' && bookingStatus !== 'CANCELED';
		if (payment.stripeSessionId && !isOver && !isPaid) {
			await this.settle(await this.readPage(payment.stripeSessionId));
		}
	}

	/**
	 * Closes the page of a canceled booking or returns the money. Without an answer of Stripe
	 * the booking stays canceled, and the same request again goes on from here.
	 */
	async finishCancel(bookingId: number): Promise<void> {
		const payment = await this.prisma.payment.findUnique({ where: { bookingId } });
		if (!payment || payment.status === 'REFUNDED' || payment.refundFailedAt) {
			return;
		}
		const { id, status, stripeSessionId } = payment;
		if (!stripeSessionId) {
			if (status === 'PAID') {
				this.logger.error(`Payment #${id} is paid without a page: nothing to refund`);
			}
			return;
		}

		try {
			const page =
				status === 'PAID'
					? await this.readPage(stripeSessionId)
					: await this.ask(`the page ${stripeSessionId}`, () =>
							this.stripe.closePage(stripeSessionId),
						);
			await this.settle(page);
		} catch (error: unknown) {
			if (!(error instanceof BadGatewayException)) {
				throw error;
			}
			this.logger.warn(`Booking #${bookingId} is canceled, its payment is not finished`);
		}
	}

	private readPage(id: string): Promise<StripePage> {
		return this.ask(`the page ${id}`, () => this.stripe.readPage(id));
	}

	private async refund(page: StripePage): Promise<RefundState> {
		const { id, paymentIntentId } = page;
		if (!paymentIntentId) {
			this.logger.error(`The page ${id} is paid, but it does not name the money`);
			return 'none';
		}
		let state = await this.readRefund(paymentIntentId, page);
		if (state === 'none') {
			await this.ask(`a refund of ${paymentIntentId}`, () =>
				this.stripe.makeRefund(paymentIntentId),
			);
			state = await this.readRefund(paymentIntentId, page);
		}
		await this.records.saveRefund(id, state);
		return state;
	}

	private readRefund(paymentIntentId: string, { amount }: StripePage): Promise<RefundState> {
		return this.ask(`refunds of ${paymentIntentId}`, () =>
			this.stripe.readRefund(paymentIntentId, amount),
		);
	}

	private async ask<T>(what: string, request: () => Promise<T>): Promise<T> {
		try {
			return await request();
		} catch (error: unknown) {
			const reason = error instanceof Error ? error.message : String(error);
			this.logger.error(`Stripe did not answer about ${what}`, reason);
			throw new BadGatewayException('Payment service temporarily unavailable');
		}
	}
}
