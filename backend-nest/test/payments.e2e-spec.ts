import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Payment } from '@prisma/client';
import Stripe from 'stripe';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { clearDatabase, createAccommodation, createUser, startTestApp } from './test-app';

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

	const sendPaidEvent = (secret: string) => {
		const event = {
			id: 'evt_test',
			object: 'event',
			type: 'checkout.session.completed',
			data: {
				object: {
					id: 'cs_test',
					payment_status: 'paid',
					metadata: { paymentId: String(payment.id) },
				},
			},
		};
		// Indented like the body that Stripe sends: the signature fits only these exact bytes
		const payload = JSON.stringify(event, null, 2);

		return request(app.getHttpServer())
			.post('/payments/webhook')
			.set('Content-Type', 'application/json')
			.set('Stripe-Signature', Stripe.webhooks.generateTestHeaderString({ payload, secret }))
			.send(payload);
	};

	const readStatuses = async () => {
		const booking = await prisma.booking.findUniqueOrThrow({
			where: { id: payment.bookingId },
			include: { payment: true },
		});
		return { booking: booking.status, payment: booking.payment?.status };
	};

	it('should confirm the booking when Stripe signed the event', async () => {
		await sendPaidEvent('whsec_fake').expect(201);

		expect(await readStatuses()).toEqual({ booking: 'CONFIRMED', payment: 'PAID' });
	});

	it('should change nothing when the signature is wrong', async () => {
		const response = await sendPaidEvent('whsec_of_somebody_else').expect(400);

		expect(response.body.message).toBe('Invalid webhook signature');
		expect(await readStatuses()).toEqual({ booking: 'PENDING', payment: 'PENDING' });
	});
});
