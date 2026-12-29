import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import type { Payment, Prisma, Role } from '@prisma/client';
import { lockBooking } from '../bookings/lock-booking';
import { PaginatedResponse } from '../common/dto/pagination.dto';
import { DemoService } from '../demo/demo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CheckoutService } from './checkout.service';
import type { CreatePaymentDto } from './dto/create-payment.dto';
import type { SearchPaymentDto } from './dto/search-payment.dto';
import { SettlementService } from './settlement.service';
import { UnpaidBookingsService } from './unpaid-bookings.service';

const PAYMENT_INCLUDE = {
	booking: { include: { accommodation: true } },
} as const;

@Injectable()
export class PaymentsService {
	private readonly logger = new Logger(PaymentsService.name);

	constructor(
		private prisma: PrismaService,
		private demo: DemoService,
		private checkout: CheckoutService,
		private settlement: SettlementService,
		private unpaid: UnpaidBookingsService,
	) {}

	async findAll(dto: SearchPaymentDto) {
		await this.unpaid.releaseForManager();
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
		await this.unpaid.releaseForRead({ userId });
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

	/** What Stripe says about the money now, for a guest who came back before its event did. */
	async check(bookingId: number, userId: number): Promise<Payment> {
		const booking = await this.prisma.booking.findUnique({
			where: { id: bookingId },
			include: { payment: true },
		});
		if (!booking) {
			throw new NotFoundException('Booking not found');
		}
		if (booking.userId !== userId) {
			throw new ForbiddenException('You can only view your own bookings');
		}
		if (!booking.payment) {
			throw new NotFoundException('Payment not found');
		}

		await this.settlement.check(booking.payment, booking.status);
		return this.prisma.payment.findUniqueOrThrow({ where: { id: booking.payment.id } });
	}
}
