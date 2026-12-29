import { Injectable, Logger } from '@nestjs/common';
import { lockBooking } from '../bookings/lock-booking';
import { PrismaService } from '../prisma/prisma.service';

/** Writes what Stripe reported about the money. */
@Injectable()
export class PaymentRecordsService {
	private readonly logger = new Logger(PaymentRecordsService.name);

	constructor(private prisma: PrismaService) {}

	async paid(paymentId: number): Promise<void> {
		const found = await this.prisma.payment.findUnique({ where: { id: paymentId } });

		if (!found) {
			this.logger.warn(`Payment #${paymentId} not found`);
			return;
		}

		await this.prisma.$transaction(async (tx) => {
			await lockBooking(tx, found.bookingId);
			const payment = await tx.payment.findUniqueOrThrow({
				where: { id: paymentId },
				include: { booking: { select: { id: true, status: true } } },
			});

			if (payment.status === 'PAID') {
				this.logger.log(`Payment #${paymentId} already processed, skipping`);
				return;
			}

			const { booking } = payment;
			await tx.payment.update({ where: { id: paymentId }, data: { status: 'PAID' } });
			if (booking.status === 'PENDING') {
				await tx.booking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED' } });
			}

			if (booking.status === 'CANCELED') {
				this.logger.warn(`Payment #${paymentId} → PAID, but booking #${booking.id} is canceled`);
				return;
			}
			this.logger.log(`Payment #${paymentId} → PAID for booking #${booking.id}`);
		});
	}
}
