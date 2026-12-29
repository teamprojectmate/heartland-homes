import type { NestExpressApplication } from '@nestjs/platform-express';
import type { BookingStatus, Payment } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	clearDatabase,
	createAccommodation,
	createUser,
	sendPaidEvent,
	startTestApp,
} from './test-app';

describe('Stripe webhook on a real database (e2e)', () => {
	let app: NestExpressApplication;
	let prisma: PrismaService;
	let payment: Payment;

	beforeAll(async () => {
		app = await startTestApp();
		prisma = app.get(PrismaService);
	});

	afterAll(async () => {
		await app.close();
	});

	beforeEach(async () => {
		await clearDatabase(app);
		const user = await createUser(app, 'customer@test.com');
		const accommodation = await createAccommodation(app, user.id);
		const booking = await prisma.booking.create({
			data: {
				accommodationId: accommodation.id,
				userId: user.id,
				checkInDate: new Date('2099-06-01'),
				checkOutDate: new Date('2099-06-05'),
			},
		});
		payment = await prisma.payment.create({ data: { bookingId: booking.id, amount: 800 } });
	});

	const readStatuses = async () => {
		const booking = await prisma.booking.findUniqueOrThrow({
			where: { id: payment.bookingId },
			include: { payment: true },
		});
		return { booking: booking.status, payment: booking.payment?.status };
	};

	it.each<[BookingStatus, BookingStatus]>([
		['PENDING', 'CONFIRMED'],
		['CONFIRMED', 'CONFIRMED'],
		['COMPLETED', 'COMPLETED'],
		['CANCELED', 'CANCELED'],
	])('should record the money for a booking that is %s and leave it %s', async (from, to) => {
		await prisma.booking.update({ where: { id: payment.bookingId }, data: { status: from } });

		await sendPaidEvent(app, payment.id).expect(201);
		expect(await readStatuses()).toEqual({ booking: to, payment: 'PAID' });

		// Stripe may send the same event again
		await sendPaidEvent(app, payment.id).expect(201);
		expect(await readStatuses()).toEqual({ booking: to, payment: 'PAID' });
	});

	it('should change nothing when the signature is wrong', async () => {
		const response = await sendPaidEvent(app, payment.id, 'whsec_of_somebody_else').expect(400);

		expect(response.body.message).toBe('Invalid webhook signature');
		expect(await readStatuses()).toEqual({ booking: 'PENDING', payment: 'PENDING' });
	});
});
