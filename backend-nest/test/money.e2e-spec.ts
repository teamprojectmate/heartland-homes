import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Accommodation, User } from '@prisma/client';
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

const STAY = { checkInDate: '2099-03-27', checkOutDate: '2099-03-30' };

describe('Money and days on a real database (e2e)', () => {
	let app: NestExpressApplication;
	let prisma: PrismaService;
	let guest: User;
	let manager: User;
	let listing: Accommodation;

	beforeAll(async () => {
		app = await startTestApp();
		prisma = app.get(PrismaService);
	});

	afterAll(async () => {
		await app.close();
	});

	beforeEach(async () => {
		createStripeSession.mockReset();
		createStripeSession.mockResolvedValue({ id: 'cs_test', url: 'https://checkout.stripe.com/1' });
		await clearDatabase(app);
		guest = await createUser(app, 'guest@test.com');
		manager = await createUser(app, 'manager@test.com', 'MANAGER');
		listing = await createAccommodation(app, manager.id, { dailyRate: 199.99 });
	});

	const send = (method: 'get' | 'post' | 'put', path: string, user: User, body?: object) =>
		request(app.getHttpServer())
			[method](path)
			.set('Authorization', authHeader(app, user))
			.send(body);

	const book = async (stay = STAY) =>
		(await send('post', '/bookings', guest, { accommodationId: listing.id, ...stay }).expect(201))
			.body;

	it('shows 199.99 × 3 as the number 599.97 everywhere and asks Stripe for 59997', async () => {
		const booking = await book();
		expect(booking).toMatchObject({ totalPrice: 599.97, accommodation: { dailyRate: 199.99 } });

		const { body: payment } = await send('post', '/payments', guest, {
			bookingId: booking.id,
		}).expect(201);
		expect(payment.amount).toBe(599.97);
		expect(createStripeSession).toHaveBeenCalledWith(
			expect.objectContaining({
				line_items: [
					{
						quantity: 1,
						price_data: expect.objectContaining({ currency: 'uah', unit_amount: 59997 }),
					},
				],
			}),
		);

		const expected = { totalPrice: 599.97, payment: { amount: 599.97 } };
		const one = await send('get', `/bookings/${booking.id}`, guest).expect(200);
		expect(one.body).toMatchObject(expected);
		for (const [path, user] of [
			['/bookings/my', guest],
			['/bookings', manager],
		] as const) {
			const { body } = await send('get', path, user).expect(200);
			expect(body.content).toMatchObject([expected]);
		}
		const payments = await send('get', '/payments', guest).expect(200);
		expect(payments.body.content).toMatchObject([
			{ amount: 599.97, booking: { totalPrice: 599.97 } },
		]);
	});

	it('keeps the total and the payment when the price of the listing changes', async () => {
		const booking = await book();
		await send('put', `/accommodations/${listing.id}`, manager, { dailyRate: 500 }).expect(200);

		const payment = await send('post', '/payments', guest, { bookingId: booking.id }).expect(201);

		expect(payment.body.amount).toBe(599.97);
		const { body } = await send('get', `/bookings/${booking.id}`, guest).expect(200);
		expect(body.totalPrice).toBe(599.97);
	});

	it('counts a new total for new dates from the price of today', async () => {
		const booking = await book();
		await send('put', `/accommodations/${listing.id}`, manager, { dailyRate: 250.5 }).expect(200);

		const { body } = await send('put', `/bookings/${booking.id}`, guest, {
			checkOutDate: '2099-03-28',
		}).expect(200);

		expect(body.totalPrice).toBe(250.5);
	});

	it('fills the total of a booking that the previous version made', async () => {
		const { id } = await book();
		await prisma.booking.update({ where: { id }, data: { totalPrice: null } });

		const payment = await send('post', '/payments', guest, { bookingId: id }).expect(201);

		expect(payment.body.amount).toBe(599.97);
		const { body } = await send('get', `/bookings/${id}`, guest).expect(200);
		expect(body.totalPrice).toBe(599.97);
	});

	it('answers with days in the format that open pages already read', async () => {
		const booking = await book();

		expect(booking).toMatchObject({
			checkInDate: '2099-03-27T00:00:00.000Z',
			checkOutDate: '2099-03-30T00:00:00.000Z',
			createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/),
		});
		const { body } = await send('get', `/accommodations/${listing.id}/booked-dates`, guest).expect(
			200,
		);
		expect(body).toEqual([
			{ checkInDate: booking.checkInDate, checkOutDate: booking.checkOutDate },
		]);
	});

	it.each(['2099-02-30', '2099-03-27T15:00:00Z', 'tomorrow', ''])(
		'refuses %j instead of a day and saves nothing',
		async (checkInDate) => {
			await send('post', '/bookings', guest, {
				accommodationId: listing.id,
				...STAY,
				checkInDate,
			}).expect(400);
			expect(await prisma.booking.count()).toBe(0);
		},
	);

	it('refuses a price that the database would round or cannot keep', async () => {
		for (const dailyRate of [199.999, 100_000.01, 1e300, 1e-7]) {
			await send('put', `/accommodations/${listing.id}`, manager, { dailyRate }).expect(400);
		}
	});

	it.each([
		['minDailyRate=199.99&maxDailyRate=199.99', 1],
		['maxDailyRate=199.98', 0],
		['maxDailyRate=1e300', 1],
	])('filters by an exact price: %s', async (query, found) => {
		const { body } = await send('get', `/accommodations/search?${query}`, guest).expect(200);
		expect(body.totalElements).toBe(found);
	});
});
