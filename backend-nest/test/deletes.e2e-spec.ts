import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Accommodation, BookingStatus, PaymentStatus, User } from '@prisma/client';
import request from 'supertest';
import { BOOKING_MESSAGES } from '../src/bookings/booking-rules';
import { databaseRefusal } from '../src/common/filters/database-refusal';
import { PrismaService } from '../src/prisma/prisma.service';
import { resetStripe } from './fake-stripe';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	dayIn,
	expectWaiting,
	inOrder,
	startTestApp,
} from './test-app';

type Person = 'owner' | 'guest' | 'manager';

const STATUSES: BookingStatus[] = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELED'];
const PAYMENTS: PaymentStatus[] = ['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'CANCELED'];

let app: NestExpressApplication;
let prisma: PrismaService;
let people: Record<Person, User>;
let listing: Accommodation;

beforeAll(async () => {
	app = await startTestApp();
	prisma = app.get(PrismaService);
});

afterAll(async () => {
	await app.close();
});

beforeEach(async () => {
	resetStripe();
	await clearDatabase(app);
	people = {
		owner: await createUser(app, 'owner@test.com'),
		guest: await createUser(app, 'guest@test.com'),
		manager: await createUser(app, 'manager@test.com', 'MANAGER'),
	};
	listing = await createAccommodation(app, people.owner.id);
});

const saveBooking = (
	status: BookingStatus = 'PENDING',
	{
		from = 30,
		to = from + 1,
		payment,
	}: { from?: number; to?: number; payment?: PaymentStatus } = {},
) =>
	prisma.booking.create({
		data: {
			accommodationId: listing.id,
			userId: people.guest.id,
			status,
			checkInDate: new Date(dayIn(from)),
			checkOutDate: new Date(dayIn(to)),
			totalPrice: 200,
			...(payment && { payment: { create: { amount: 200, status: payment } } }),
		},
	});

const remove = (who: Person, path: string) =>
	request(app.getHttpServer()).delete(path).set('Authorization', authHeader(app, people[who]));
const post = (path: string, body: object) =>
	request(app.getHttpServer())
		.post(path)
		.set('Authorization', authHeader(app, people.guest))
		.send(body);
const book = () =>
	post('/bookings', {
		accommodationId: listing.id,
		checkInDate: dayIn(40),
		checkOutDate: dayIn(42),
	});

const counts = async () => ({
	users: await prisma.user.count(),
	listings: await prisma.accommodation.count(),
	bookings: await prisma.booking.count(),
	payments: await prisma.payment.count(),
});

describe('Deletes (e2e)', () => {
	it.each(PAYMENTS)('nothing above a payment is deleted: %s', async (payment) => {
		// Over and canceled, so only the payment can be the reason
		const { id } = await saveBooking('CANCELED', { from: -5, payment });
		const before = await counts();

		for (const [who, path, message] of [
			['guest', `/bookings/${id}`, BOOKING_MESSAGES.hasPayment],
			['manager', `/bookings/${id}`, BOOKING_MESSAGES.hasPayment],
			['owner', `/accommodations/${listing.id}`, 'Accommodation has bookings with payments'],
			['manager', `/accommodations/${listing.id}`, 'Accommodation has bookings with payments'],
			['manager', `/users/${people.guest.id}`, 'User has bookings with payments'],
			['manager', `/users/${people.owner.id}`, 'User has bookings with payments'],
		] as const) {
			const { status, body } = await remove(who, path);
			expect([path, status, body.message]).toEqual([path, 409, message]);
		}
		expect(await counts()).toEqual(before);
	});

	it.each(STATUSES)('a guest deletes only a canceled booking: %s', async (status) => {
		const { id } = await saveBooking(status);
		const { status: answer, body } = await remove('guest', `/bookings/${id}`);

		const isDeleted = status === 'CANCELED';
		expect(answer).toBe(isDeleted ? 200 : 409);
		if (!isDeleted) expect(body.message).toBe(BOOKING_MESSAGES.cancelFirst);
		expect(await prisma.booking.count()).toBe(isDeleted ? 0 : 1);
	});

	it.each(STATUSES)('a manager deletes a booking without a payment: %s', async (status) => {
		const { id } = await saveBooking(status);
		await remove('manager', `/bookings/${id}`).expect(200);
		expect(await prisma.booking.count()).toBe(0);
	});

	describe.each([
		['a listing', () => `/accommodations/${listing.id}`],
		['its owner', () => `/users/${people.owner.id}`],
	])('%s', (_name, path) => {
		it.each<[string, BookingStatus, number, number, boolean]>([
			['a waiting booking ahead', 'PENDING', 30, 31, false],
			['a confirmed booking ahead', 'CONFIRMED', 30, 31, false],
			['a guest who leaves tomorrow', 'CONFIRMED', -1, 1, false],
			['a guest who leaves today', 'CONFIRMED', -1, 0, true],
			['a completed booking', 'COMPLETED', 30, 31, true],
			['a canceled booking', 'CANCELED', 30, 31, true],
		])('with %s', async (_case, status, from, to, isDeleted) => {
			await saveBooking(status, { from, to });
			await remove('manager', path()).expect(isDeleted ? 200 : 409);
			expect(await prisma.accommodation.count()).toBe(isDeleted ? 0 : 1);
			expect(await prisma.booking.count()).toBe(isDeleted ? 0 : 1);
		});

		it('is deleted first: nobody books it any more', async () => {
			const order = await inOrder(prisma, 'accommodations', listing.id, [
				() => remove('manager', path()),
				book,
			]);
			expect(order).toEqual([200, 404]);
		});

		it('is booked first: it stays, and so does the booking', async () => {
			const order = await inOrder(prisma, 'accommodations', listing.id, [
				book,
				() => remove('manager', path()),
			]);
			expect(order).toEqual([201, 409]);
			expect(await prisma.booking.count()).toBe(1);
		});

		it('stays when a payment appears after the check', async () => {
			const { id } = await saveBooking('PENDING', { from: -5 });
			let answer: Promise<request.Response> | undefined;
			await prisma.$transaction(async (tx) => {
				await tx.payment.create({ data: { bookingId: id, amount: 200 } });
				answer = remove('manager', path()).then((response) => response);
				await expectWaiting(prisma, 1);
			});

			const response = await answer;
			expect(response?.status).toBe(409);
			expect(response?.body.message).toBe('This record is connected to other records');
			expect(await counts()).toMatchObject({ listings: 1, bookings: 1, payments: 1 });
		});
	});

	it('a user who has only their own bookings is deleted with them', async () => {
		await saveBooking();
		await remove('manager', `/users/${people.guest.id}`).expect(200);
		expect(await counts()).toMatchObject({ users: 2, listings: 1, bookings: 0 });
	});

	it('a booking and its payment at once: whoever is first wins', async () => {
		const pay = (bookingId: number) => () => post('/payments', { bookingId });
		const removeBooking = (id: number) => () => remove('manager', `/bookings/${id}`);

		const paid = await saveBooking();
		expect(
			await inOrder(prisma, 'bookings', paid.id, [pay(paid.id), removeBooking(paid.id)]),
		).toEqual([201, 409]);
		const deleted = await saveBooking('PENDING', { from: 50 });
		expect(
			await inOrder(prisma, 'bookings', deleted.id, [removeBooking(deleted.id), pay(deleted.id)]),
		).toEqual([200, 404]);
		expect(await counts()).toMatchObject({ bookings: 1, payments: 1 });
	});
});

describe('Rules that PostgreSQL holds alone (e2e)', () => {
	const codeOf = (write: Promise<unknown>): Promise<string> =>
		write.then(
			() => 'saved',
			(err: Error) => /23P01|23514/.exec(err.message)?.[0] ?? err.message,
		);

	it.each<[string, number, number, BookingStatus, string]>([
		['the same days', 30, 34, 'PENDING', '23P01'],
		['one common night', 33, 36, 'CONFIRMED', '23P01'],
		['days inside', 31, 32, 'COMPLETED', '23P01'],
		['the day of check-out', 34, 36, 'PENDING', 'saved'],
		['until the day of check-in', 28, 30, 'PENDING', 'saved'],
		['a canceled one', 30, 34, 'CANCELED', 'saved'],
		['no nights', 40, 40, 'PENDING', '23514'],
		['days in the wrong order', 42, 40, 'PENDING', '23514'],
	])('a booking next to another one: %s', async (_name, from, to, status, expected) => {
		await saveBooking('PENDING', { from: 30, to: 34 });
		const code = await codeOf(saveBooking(status, { from, to }));
		// Days in the wrong order are not a range at all
		expect(code).toMatch(from > to ? /23514|range lower bound/ : expected);
		expect(await prisma.booking.count()).toBe(expected === 'saved' ? 2 : 1);
	});

	it('a canceled booking leaves its days to the next guest, another listing has its own', async () => {
		await saveBooking('CANCELED');
		await saveBooking('PENDING');
		listing = await createAccommodation(app, people.owner.id);
		await saveBooking('PENDING');
		expect(await prisma.booking.count()).toBe(3);
	});

	it('many bookings of the same days at once leave one', async () => {
		const results = await Promise.allSettled(Array.from({ length: 5 }, () => saveBooking()));
		expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
		expect(await prisma.booking.count()).toBe(1);
	});

	it('the real error of an overlap becomes a refusal and not a 500', async () => {
		await saveBooking();
		const err: unknown = await saveBooking().catch((reason: unknown) => reason);
		expect(databaseRefusal(err)).toEqual({
			status: 409,
			message: 'Selected dates are not available',
		});
	});

	it('no sums of zero or less, no bedrooms below zero, no place for zero guests', async () => {
		const { id } = await saveBooking();
		for (const sum of [0, -1]) {
			const writes = [
				createAccommodation(app, people.owner.id, { dailyRate: sum }),
				prisma.booking.update({ where: { id }, data: { totalPrice: sum } }),
				prisma.payment.create({ data: { bookingId: id, amount: sum } }),
			];
			expect(await Promise.all(writes.map(codeOf))).toEqual(['23514', '23514', '23514']);
		}
		expect(await codeOf(createAccommodation(app, people.owner.id, { bedrooms: -1 }))).toBe('23514');
		expect(await codeOf(createAccommodation(app, people.owner.id, { bedrooms: 0 }))).toBe('saved');
		expect(await codeOf(createAccommodation(app, people.owner.id, { maxGuests: 0 }))).toBe('23514');
		expect(await codeOf(prisma.booking.update({ where: { id }, data: { guests: 0 } }))).toBe(
			'23514',
		);
	});
});
