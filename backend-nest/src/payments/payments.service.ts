import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Payment, Prisma, Role } from '@prisma/client';
import type Stripe from 'stripe';
import { lockBooking } from '../bookings/lock-booking';
import { PaginatedResponse } from '../common/dto/pagination.dto';
import { DemoService } from '../demo/demo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CheckoutService } from './checkout.service';
import type { CreatePaymentDto } from './dto/create-payment.dto';
import type { SearchPaymentDto } from './dto/search-payment.dto';
import { PaymentRecordsService } from './payment-records.service';
import { StripeGateway } from './stripe-gateway.service';

const NUMERIC_PATTERN = /^\d+$/;

const PAYMENT_INCLUDE = {
	booking: { include: { accommodation: true } },
} as const;

@Injectable()
export class PaymentsService {
	private readonly logger = new Logger(PaymentsService.name);

	constructor(
		private prisma: PrismaService,
		private configService: ConfigService,
		private demo: DemoService,
		private checkout: CheckoutService,
		private records: PaymentRecordsService,
		private stripe: StripeGateway,
	) {}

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

	create(dto: CreatePaymentDto, userId: number): Promise<Payment> {
		return this.checkout.start(dto.bookingId, userId);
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

		if (!this.stripe.isConfigured || !webhookSecret) {
			this.logger.warn('Stripe not configured, skipping webhook');
			return;
		}

		let event: Stripe.Event;
		try {
			event = this.stripe.readEvent(payload, signature, webhookSecret);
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

			await this.records.paid(Number(rawPaymentId));
		}
	}
}
