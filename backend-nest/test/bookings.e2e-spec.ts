import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Accommodation, Booking, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createStripeSession,
	createUser,
	startTestApp,
} from './test-app';

const PARALLEL_REQUESTS = 5;

describe('Bookings on a real database (e2e)', () => {
	let app: NestExpressApplication;
	let prisma: PrismaService;
	let owner: User;
	let accommodation: Accommodation;

	beforeAll(async () => {
		app = await startTestApp();
		prisma = app.get(PrismaService);
	});

	afterAll(async () => {
		await app.close();
	});

	beforeEach(async () => {
		createStripeSession.mockReset();
		await clearDatabase(app);
		owner = await createUser(app, 'owner@test.com');
		accommodation = await createAccommodation(app, owner.id);
	});

	const saveBooking = (checkIn: string, checkOut: string): Promise<Booking> =>
		prisma.booking.create({
			data: {
				accommodationId: accommodation.id,
				userId: owner.id,
				checkInDate: new Date(checkIn),
				checkOutDate: new Date(checkOut),
			},
		});

	const requestBooking = (user: User, checkInDate: string, checkOutDate: string) =>
		request(app.getHttpServer())
			.post('/bookings')
			.set('Authorization', authHeader(app, user))
			.send({ accommodationId: accommodation.id, checkInDate, checkOutDate });

	const moveBooking = (booking: Booking, checkInDate: string, checkOutDate: string) =>
		request(app.getHttpServer())
			.put(`/bookings/${booking.id}`)
			.set('Authorization', authHeader(app, owner))
			.send({ checkInDate, checkOutDate });

	describe('Dates', () => {
		it('should accept only one of several bookings of the same dates sent at once', async () => {
			const guests = await Promise.all(
				Array.from({ length: PARALLEL_REQUESTS }, (_, i) => createUser(app, `guest${i}@test.com`)),
			);

			const responses = await Promise.all(
				guests.map((guest) => requestBooking(guest, '2099-06-01', '2099-06-05')),
			);

			expect(responses.map(({ status }) => status).sort()).toEqual([201, 409, 409, 409, 409]);
			expect(await prisma.booking.count()).toBe(1);
		});

		it('should move only one of several bookings to the same dates at once', async () => {
			const bookings = await Promise.all(
				Array.from({ length: PARALLEL_REQUESTS }, (_, i) =>
					saveBooking(`2099-06-${10 + i}`, `2099-06-${11 + i}`),
				),
			);

			const responses = await Promise.all(
				bookings.map((booking) => moveBooking(booking, '2099-08-01', '2099-08-05')),
			);

			expect(responses.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409, 409]);
			expect(await prisma.booking.count({ where: { checkInDate: new Date('2099-08-01') } })).toBe(
				1,
			);
		});

		it('should allow stays that only share the day of arrival and departure', async () => {
			await saveBooking('2099-06-01', '2099-06-05');

			await requestBooking(owner, '2099-06-05', '2099-06-08').expect(201);
			await requestBooking(owner, '2099-05-28', '2099-06-01').expect(201);
			await requestBooking(owner, '2099-06-04', '2099-06-05').expect(409);
		});

		it('should free the dates of a canceled booking', async () => {
			const booking = await saveBooking('2099-06-01', '2099-06-05');
			await requestBooking(owner, '2099-06-01', '2099-06-05').expect(409);

			await request(app.getHttpServer())
				.put(`/bookings/${booking.id}`)
				.set('Authorization', authHeader(app, owner))
				.send({ status: 'CANCELED' })
				.expect(200);

			await requestBooking(owner, '2099-06-01', '2099-06-05').expect(201);
		});
	});

	describe('Another customer', () => {
		let stranger: string;
		let booking: Booking;

		beforeEach(async () => {
			stranger = authHeader(app, await createUser(app, 'stranger@test.com'));
			booking = await saveBooking('2099-06-01', '2099-06-05');
		});

		const readBooking = () =>
			prisma.booking.findUnique({ where: { id: booking.id }, include: { payment: true } });

		it('should not read, change or delete the booking', async () => {
			const before = await readBooking();
			const path = `/bookings/${booking.id}`;
			const server = app.getHttpServer();

			await request(server).get(path).set('Authorization', stranger).expect(403);
			await request(server)
				.put(path)
				.set('Authorization', stranger)
				.send({ checkInDate: '2099-06-02' })
				.expect(403);
			await request(server)
				.put(path)
				.set('Authorization', stranger)
				.send({ status: 'CANCELED' })
				.expect(403);
			await request(server).delete(path).set('Authorization', stranger).expect(403);

			expect(await readBooking()).toEqual(before);
		});

		it('should not pay for the booking', async () => {
			const response = await request(app.getHttpServer())
				.post('/payments')
				.set('Authorization', stranger)
				.send({ bookingId: booking.id })
				.expect(400);

			expect(response.body.message).toBe('You can only pay for your own bookings');
			expect(createStripeSession).not.toHaveBeenCalled();
			expect((await readBooking())?.payment).toBeNull();
		});

		it('should not cancel the payment', async () => {
			const payment = await prisma.payment.create({ data: { bookingId: booking.id, amount: 800 } });

			await request(app.getHttpServer())
				.get(`/payments/cancel?id=${payment.id}`)
				.set('Authorization', stranger)
				.expect(403);

			expect((await readBooking())?.payment).toEqual(payment);
		});

		it('should not see the booking or the payment in the lists', async () => {
			await prisma.payment.create({ data: { bookingId: booking.id, amount: 800 } });
			const list = (path: string, authorization: string) =>
				request(app.getHttpServer()).get(path).set('Authorization', authorization);
			const ownerHeader = authHeader(app, owner);

			for (const path of ['/bookings/my', '/payments']) {
				// The owner sees the row, so an empty list for the stranger is not an accident
				expect((await list(path, ownerHeader).expect(200)).body.totalElements).toBe(1);

				const response = await list(`${path}?userId=${owner.id}`, stranger).expect(200);
				expect(response.body).toMatchObject({ content: [], totalElements: 0 });
			}
			await list('/bookings', stranger).expect(403);
		});
	});
});
