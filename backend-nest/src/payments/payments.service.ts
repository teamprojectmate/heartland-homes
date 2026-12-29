import {
	BadGatewayException,
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Accommodation, Booking, Payment, Prisma, Role } from '@prisma/client';
import Stripe from 'stripe';
import { lockBooking } from '../bookings/lock-booking';
import { nightsBetween } from '../common/calendar';
import { PaginatedResponse } from '../common/dto/pagination.dto';
import { CURRENCY, stayTotal, toKopiykas } from '../common/money';
import { DemoService } from '../demo/demo.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreatePaymentDto } from './dto/create-payment.dto';
import type { SearchPaymentDto } from './dto/search-payment.dto';

const NUMERIC_PATTERN = /^\d+$/;

const PAYMENT_INCLUDE = {
	booking: { include: { accommodation: true } },
} as const;

type BookingWithListing = Booking & { accommodation: Accommodation };

@Injectable()
export class PaymentsService {
	private readonly logger = new Logger(PaymentsService.name);
	private stripe: Stripe | null = null;

	constructor(
		private prisma: PrismaService,
		private configService: ConfigService,
		private demo: DemoService,
	) {
		const stripeKey = this.configService.get<string>('STRIPE_SECRET_KEY');
		if (stripeKey?.startsWith('sk_')) {
			this.stripe = new Stripe(stripeKey);
		}
	}

	async findAll(dto: SearchPaymentDto) {
		const where: Prisma.PaymentWhereInput = {};

		if (dto.userId) {
			where.booking = { userId: dto.userId };
		}

		if (dto.status) {
			where.status = dto.status;
		}

		const [items, total] = await Promise.all([
			this.prisma.payment.findMany({
				where,
				skip: dto.skip,
				take: dto.size,
				orderBy: { id: 'desc' },
				include: PAYMENT_INCLUDE,
			}),
			this.prisma.payment.count({ where }),
		]);

		return new PaginatedResponse(items, total, dto.page, dto.size);
	}

	async findByUser(userId: number, dto: SearchPaymentDto) {
		const where: Prisma.PaymentWhereInput = {
			booking: { userId },
			...(dto.status && { status: dto.status }),
		};

		const [items, total] = await Promise.all([
			this.prisma.payment.findMany({
				where,
				skip: dto.skip,
				take: dto.size,
				orderBy: { id: 'desc' },
				include: PAYMENT_INCLUDE,
			}),
			this.prisma.payment.count({ where }),
		]);

		return new PaginatedResponse(items, total, dto.page, dto.size);
	}

	async create(dto: CreatePaymentDto, userId: number) {
		const { booking, payment } = await this.prisma.$transaction((tx) =>
			this.startPayment(tx, dto.bookingId, userId),
		);

		this.logger.log(
			`Payment #${payment.id} created: ${payment.amount} ${CURRENCY} for booking #${booking.id}`,
		);

		// After the transaction: a slow answer of Stripe must not hold the lock of the booking
		const sessionUrl = this.stripe ? await this.openCheckout(this.stripe, booking, payment) : null;

		return { ...payment, sessionUrl };
	}

	private async startPayment(tx: Prisma.TransactionClient, bookingId: number, userId: number) {
		await lockBooking(tx, bookingId);
		const booking = await tx.booking.findUniqueOrThrow({
			where: { id: bookingId },
			include: { accommodation: true, payment: true },
		});

		if (booking.userId !== userId) {
			throw new BadRequestException('You can only pay for your own bookings');
		}

		if (booking.status === 'CANCELED') {
			throw new BadRequestException('Cannot pay for a canceled booking');
		}

		if (booking.payment && booking.payment.status !== 'CANCELED') {
			throw new BadRequestException('Payment already exists for this booking');
		}

		if (booking.status === 'COMPLETED') {
			throw new ConflictException('Cannot pay for a completed booking');
		}

		if (booking.accommodation.status === 'REJECTED') {
			throw new ConflictException('Accommodation is not available for booking');
		}

		// Delete canceled payment so a new one can be created
		if (booking.payment) {
			await tx.payment.delete({ where: { id: booking.payment.id } });
		}

		const amount = await this.savedTotal(tx, booking);
		const payment = await tx.payment.create({
			data: { bookingId, amount, currency: CURRENCY, status: 'PENDING' },
		});
		return { booking, payment };
	}

	private async openCheckout(
		stripe: Stripe,
		booking: BookingWithListing,
		payment: Payment,
	): Promise<string | null> {
		const rawFrontendUrl =
			this.configService.get<string>('FRONTEND_URL') ?? 'http://localhost:5173';
		const frontendUrl = rawFrontendUrl.split(',')[0] ?? 'http://localhost:5173';
		const nights = nightsBetween(booking.checkInDate, booking.checkOutDate);

		try {
			const session = await stripe.checkout.sessions.create({
				payment_method_types: ['card'],
				line_items: [
					{
						price_data: {
							currency: CURRENCY.toLowerCase(),
							product_data: {
								name: booking.accommodation.name,
								description: `${nights} night(s) in ${booking.accommodation.city}`,
							},
							unit_amount: toKopiykas(payment.amount),
						},
						quantity: 1,
					},
				],
				mode: 'payment',
				success_url: `${frontendUrl}/payment-success?bookingId=${booking.id}`,
				cancel_url: `${frontendUrl}/payment-cancel?bookingId=${booking.id}`,
				metadata: {
					paymentId: String(payment.id),
					bookingId: String(booking.id),
				},
			});

			await this.prisma.payment.update({
				where: { id: payment.id },
				data: { stripeSessionId: session.id, sessionUrl: session.url },
			});
			return session.url;
		} catch (err: unknown) {
			this.logger.error(
				'Stripe session creation failed',
				err instanceof Error ? err.message : String(err),
			);

			await this.prisma.payment.update({
				where: { id: payment.id },
				data: { status: 'FAILED' },
			});

			throw new BadGatewayException('Payment service temporarily unavailable');
		}
	}

	async cancel(paymentId: number, userId: number, userRole: Role) {
		const payment = await this.prisma.payment.findUnique({
			where: { id: paymentId },
			include: { booking: { select: { userId: true } } },
		});

		if (!payment) {
			throw new NotFoundException('Payment not found');
		}

		if (payment.booking.userId !== userId && userRole !== 'MANAGER') {
			throw new ForbiddenException('You can only cancel your own payments');
		}

		await this.demo.checkPaymentCancel(payment.booking.userId, userId, userRole);

		const canceled = await this.prisma.$transaction(async (tx) => {
			await lockBooking(tx, payment.bookingId);
			// Read again: Stripe may have reported the money a moment ago
			const current = await tx.payment.findUnique({ where: { id: paymentId } });
			if (!current) {
				throw new NotFoundException('Payment not found');
			}
			if (current.status === 'PAID') {
				throw new BadRequestException('Cannot cancel a paid payment');
			}
			return tx.payment.update({ where: { id: paymentId }, data: { status: 'CANCELED' } });
		});

		this.logger.log(`Payment #${paymentId} canceled`);
		return canceled;
	}

	async handleStripeWebhook(payload: Buffer, signature: string) {
		const webhookSecret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');

		if (!this.stripe || !webhookSecret) {
			this.logger.warn('Stripe not configured, skipping webhook');
			return;
		}

		let event: Stripe.Event;
		try {
			event = this.stripe.webhooks.constructEvent(payload, signature, webhookSecret);
		} catch (err: unknown) {
			this.logger.error(
				'Invalid Stripe webhook signature',
				err instanceof Error ? err.message : String(err),
			);
			throw new BadRequestException('Invalid webhook signature');
		}

		if (event.type === 'checkout.session.completed') {
			const session = event.data.object;

			if (session.payment_status !== 'paid') {
				this.logger.log(`Webhook: session ${session.id} is not paid yet, skipping`);
				return;
			}

			const rawPaymentId = session.metadata?.['paymentId'];

			if (!rawPaymentId || !NUMERIC_PATTERN.test(rawPaymentId)) {
				this.logger.warn(`Webhook: invalid paymentId in metadata: ${rawPaymentId}`);
				return;
			}

			await this.recordPaid(Number(rawPaymentId));
		}
	}

	private async recordPaid(paymentId: number): Promise<void> {
		const found = await this.prisma.payment.findUnique({ where: { id: paymentId } });

		if (!found) {
			this.logger.warn(`Webhook: payment #${paymentId} not found`);
			return;
		}

		await this.prisma.$transaction(async (tx) => {
			await lockBooking(tx, found.bookingId);
			const payment = await tx.payment.findUnique({
				where: { id: paymentId },
				include: { booking: { select: { id: true, status: true } } },
			});

			if (!payment) {
				this.logger.warn(`Webhook: payment #${paymentId} was replaced by a new one`);
				return;
			}

			if (payment.status === 'PAID') {
				this.logger.log(`Webhook: payment #${paymentId} already processed, skipping`);
				return;
			}

			const { booking } = payment;
			await tx.payment.update({ where: { id: paymentId }, data: { status: 'PAID' } });
			if (booking.status === 'PENDING') {
				await tx.booking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED' } });
			}

			if (booking.status === 'CANCELED') {
				this.logger.warn(
					`Webhook: payment #${paymentId} → PAID, but booking #${booking.id} is canceled`,
				);
				return;
			}
			this.logger.log(`Webhook: payment #${paymentId} → PAID for booking #${booking.id}`);
		});
	}

	/** Empty only in a booking that the previous version of the API made: it is filled here. */
	private async savedTotal(
		tx: Prisma.TransactionClient,
		booking: BookingWithListing,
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
