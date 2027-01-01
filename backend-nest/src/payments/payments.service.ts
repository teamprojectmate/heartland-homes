import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Payment, Prisma } from '@prisma/client';
import { NOT_IN_LISTS } from '../accommodations/listing-fields';
import { PaginatedResponse, skipOf } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CheckoutService } from './checkout.service';
import type { CreatePaymentDto } from './dto/create-payment.dto';
import type { SearchPaymentDto } from './dto/search-payment.dto';
import { hidePage } from './hide-page';
import { SettlementService } from './settlement.service';
import { UnpaidBookingsService } from './unpaid-bookings.service';

const PAYMENT_INCLUDE = {
	booking: { include: { accommodation: { omit: NOT_IN_LISTS } } },
} as const;

@Injectable()
export class PaymentsService {
	constructor(
		private prisma: PrismaService,
		private checkout: CheckoutService,
		private settlement: SettlementService,
		private unpaid: UnpaidBookingsService,
	) {}

	async findAll(dto: SearchPaymentDto, viewerId: number) {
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
				skip: skipOf(dto),
				take: dto.size,
				orderBy: { id: 'desc' },
				include: PAYMENT_INCLUDE,
			}),
			this.prisma.payment.count({ where }),
		]);

		const content = items.map((payment) => hidePage(payment, payment.booking.userId === viewerId));

		return new PaginatedResponse(content, total, dto.page, dto.size);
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
				skip: skipOf(dto),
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
