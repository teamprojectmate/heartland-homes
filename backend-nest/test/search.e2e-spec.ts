import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AccommodationStatus, Prisma, User } from '@prisma/client';
import request from 'supertest';
import { UnpaidBookingsService } from '../src/payments/unpaid-bookings.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { readStripeSession, resetStripe, saveStripePage } from './fake-stripe';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	dayIn,
	startTestApp,
} from './test-app';

const MINUTE = 60_000;

let app: NestExpressApplication;
let prisma: PrismaService;
let owner: User;
let guest: User;

beforeAll(async () => {
	app = await startTestApp();
	prisma = app.get(PrismaService);
});

afterAll(async () => {
	await app.close();
});

beforeEach(async () => {
	resetStripe();
	Object.assign(app.get(UnpaidBookingsService), { silentUntil: 0 });
	await clearDatabase(app);
	owner = await createUser(app, 'owner@test.com');
	guest = await createUser(app, 'guest@test.com');
});

const ago = (minutes: number): Date => new Date(Date.now() - minutes * MINUTE);
const dates = (from: number, to: number) => `checkIn=${dayIn(from)}&checkOut=${dayIn(to)}`;
const ask = (query: string, viewer?: User) => {
	const call = request(app.getHttpServer()).get(`/accommodations/search?${query}`);
	return viewer ? call.set('Authorization', authHeader(app, viewer)) : call;
};
const found = async (query: string, viewer?: User): Promise<number[]> => {
	const { body } = await ask(query, viewer).expect(200);
	expect(body.totalElements).toBe(body.content.length);
	return body.content.map(({ id }: { id: number }) => id);
};
const list = async (data: Partial<Prisma.AccommodationUncheckedCreateInput> = {}) =>
	(await createAccommodation(app, owner.id, data)).id;

/** Holds the nights from the 10th to the 13th day. */
const book = async (
	accommodationId: number,
	booking: Partial<Prisma.BookingUncheckedCreateInput> = {},
	payment?: Partial<Prisma.PaymentUncheckedCreateInput>,
): Promise<number> => {
	const { id } = await prisma.booking.create({
		data: {
			accommodationId,
			userId: guest.id,
			checkInDate: new Date(dayIn(10)),
			checkOutDate: new Date(dayIn(13)),
			totalPrice: 600,
			...(payment && { payment: { create: { amount: 600, ...payment } } }),
			...booking,
		},
	});
	return id;
};
const statusOf = async (id: number) =>
	(await prisma.booking.findUniqueOrThrow({ where: { id } })).status;

describe('Search for free dates (e2e)', () => {
	it.each([
		[7, 10, true],
		[9, 11, false],
		[10, 13, false],
		[11, 12, false],
		[12, 14, false],
		[13, 15, true],
		[8, 15, false],
	])('booked for 10–13, asked for %i–%i: free is %s', async (from, to, isFree) => {
		const taken = await list();
		const other = await list();
		await book(taken);

		expect(await found(dates(from, to))).toEqual(isFree ? [other, taken] : [other]);
	});

	it.each<[string, boolean, Partial<Prisma.BookingUncheckedCreateInput>]>([
		['confirmed', false, { status: 'CONFIRMED' }],
		['completed', false, { status: 'COMPLETED' }],
		['canceled', true, { status: 'CANCELED' }],
		['a practice booking', false, { isPractice: true, createdAt: ago(31) }],
		['not paid for 29 minutes', false, { createdAt: ago(29) }],
		['not paid for 31 minutes', true, { createdAt: ago(31) }],
	])('%s: free is %s', async (_name, isFree, booking) => {
		const id = await list();
		await book(id, booking);
		expect(await found(dates(10, 13))).toEqual(isFree ? [id] : []);
	});

	it('an unpaid booking for other dates is left alone', async () => {
		const id = await book(await list(), { createdAt: ago(31) });
		await ask(dates(13, 15)).expect(200);
		await ask('guests=1').expect(200);
		expect(await statusOf(id)).toBe('PENDING');
	});

	it('the price of the stay is the price of the booking', async () => {
		const id = await list({ dailyRate: 199.99 });

		const { body } = await ask(dates(10, 13)).expect(200);
		const { body: booking } = await request(app.getHttpServer())
			.post('/bookings')
			.set('Authorization', authHeader(app, guest))
			.send({ accommodationId: id, checkInDate: dayIn(10), checkOutDate: dayIn(13) })
			.expect(201);

		expect(body.content).toMatchObject([{ id, stay: { nights: 3, total: 599.97 } }]);
		expect(booking.totalPrice).toBe(599.97);
	});

	it('without dates there is no price of a stay', async () => {
		await list();
		const { body } = await ask('').expect(200);
		expect(body.content[0]).not.toHaveProperty('stay');
	});
});

describe('Overdue Stripe pages in a search (e2e)', () => {
	it('5 are asked about, the oldest first, the rest in the next search', async () => {
		const ids: number[] = [];
		for (let index = 0; index < 7; index++) {
			const id = await list();
			const stripeSessionId = saveStripePage(`cs_${index}`, 'expired');
			await book(id, { createdAt: ago(31) }, { stripeSessionId, expiresAt: ago(1) });
			ids.unshift(id);
		}

		expect(await found(dates(10, 13))).toEqual(ids.slice(2));
		expect(readStripeSession).toHaveBeenCalledTimes(5);
		expect(await found(dates(10, 13))).toEqual(ids);
	});

	it('Stripe is silent: an answer in about 3 s, the next search does not ask', async () => {
		readStripeSession.mockImplementation(() => new Promise(() => {}));
		const free = await list();
		const payment = { stripeSessionId: 'cs_silent', expiresAt: ago(1) };
		await book(await list(), { createdAt: ago(31) }, payment);

		const start = Date.now();
		expect(await found(dates(10, 13))).toEqual([free]);
		expect(Date.now() - start).toBeLessThan(4000);

		const again = Date.now();
		expect(await found(dates(10, 13))).toEqual([free]);
		expect(Date.now() - again).toBeLessThan(1000);
		expect(readStripeSession).toHaveBeenCalledTimes(1);
	}, 10_000);

	it('a booking whose page is not asked about is not locked: somebody may be booking its dates', async () => {
		Object.assign(app.get(UnpaidBookingsService), { silentUntil: Date.now() + MINUTE });
		const payment = { stripeSessionId: 'cs_silent', expiresAt: ago(1) };
		await book(await list(), { createdAt: ago(31) }, payment);
		// PostgreSQL keeps here the number of the last transaction that locked the row
		const lastLock = () => prisma.$queryRaw`SELECT xmax::text FROM bookings`;
		const before = await lastLock();

		expect(await found(dates(10, 13))).toEqual([]);

		expect(await lastLock()).toEqual(before);
	});
});

describe('Search by guests and bedrooms (e2e)', () => {
	it.each([
		['guests', 'maxGuests'],
		['bedrooms', 'bedrooms'],
	])('%s: at least so many, and not an unknown number', async (field, column) => {
		const unknown = await list({ [column]: null });
		const four = await list({ [column]: 4 });
		const five = await list({ [column]: 5 });

		expect(await found(`${field}=4`)).toEqual([five, four]);
		expect(await found(`${field}=5`)).toEqual([five]);
		expect(await found(`${field}=6`)).toEqual([]);
		expect(await found('')).toEqual([five, four, unknown]);
	});

	it('amenities: all of them, compared exactly', async () => {
		const both = await list({ amenities: ['WiFi', 'Parking', 'Shared Kitchen'] });
		const one = await list({ amenities: ['WiFi', 'Kitchen'] });
		await list({ amenities: [] });

		expect(await found('amenities=WiFi')).toEqual([one, both]);
		expect(await found('amenities=Parking,%20WiFi')).toEqual([both]);
		expect(await found('amenities=WiFi,WiFi')).toEqual([one, both]);
		expect(await found('amenities=Kitchen')).toEqual([one]);
		expect(await found('amenities=Kitchen,Parking')).toEqual([]);
		for (const nothing of ['wifi', 'Wi', '%25', "WiFi'%20OR%201=1--"]) {
			expect(await found(`amenities=${nothing}`)).toEqual([]);
		}
	});

	it('all filters work together', async () => {
		const wanted = {
			city: 'Lviv',
			maxGuests: 4,
			bedrooms: 2,
			dailyRate: 300,
			amenities: ['Parking', 'WiFi'],
		};
		const id = await list(wanted);
		await book(await list(wanted));
		for (const other of [
			{ city: 'Kyiv' },
			{ maxGuests: 3 },
			{ bedrooms: 1 },
			{ dailyRate: 301 },
			{ amenities: ['WiFi'] },
		]) {
			await list({ ...wanted, ...other });
		}
		const query = `city=lviv&guests=4&bedrooms=2&maxDailyRate=300&type=HOTEL&amenities=WiFi,Parking&${dates(10, 13)}`;
		expect(await found(query)).toEqual([id]);
	});

	it.each<AccommodationStatus>(['REQUIRES_VERIFICATION', 'REJECTED'])(
		'a listing that is %s is shown only to its owner',
		async (status) => {
			const id = await list({ status, maxGuests: 4, bedrooms: 2 });
			const query = `guests=2&bedrooms=1&status=${status}&${dates(10, 13)}`;
			expect(await found(query)).toEqual([]);
			expect(await found(query, guest)).toEqual([]);
			expect(await found(query, owner)).toEqual([id]);
		},
	);
});

describe('Values that a search refuses (e2e)', () => {
	const day = dayIn(10);

	it.each([
		`checkIn=${day}`,
		`checkOut=${day}`,
		`checkIn=${day}&checkOut=`,
		`checkIn=&checkOut=${day}`,
		'checkIn=&checkOut=',
		'checkIn=2027-02-30&checkOut=2027-03-03',
		`checkIn=${day}T10:00:00Z&checkOut=${dayIn(12)}`,
		`checkIn=${day}&checkIn=${dayIn(11)}&checkOut=${dayIn(12)}`,
		`checkIn[a]=${day}&checkOut=${dayIn(12)}`,
		`checkIn[]=${day}&checkOut=${dayIn(12)}`,
		...['guests', 'bedrooms'].flatMap((field) =>
			['=', '=%20', '=abc', '=2.5', '=-1', '=1e400', '=null', '=true', '[a]=1', '[]=1'].map(
				(rest) => field + rest,
			),
		),
		'guests=1&guests=2',
		'amenities=a&amenities=b',
		...['=', '=%20', '=,', '=a,,b', '=a,', '=%00', '[a]=1', '[]=a', '[0]=a', '[length]=1'].map(
			(rest) => `amenities${rest}`,
		),
		`amenities=${'a'.repeat(51)}`,
		`amenities=${Array(11).fill('a')}`,
		'bedrooms=1&bedrooms=2',
	])('%s: 400', async (query) => {
		await ask(query).expect(400);
	});

	it.each([
		[-1, 2, 'Check-in date cannot be in the past'],
		[5, 5, 'Check-out date must be after check-in date'],
		[5, 4, 'Check-out date must be after check-in date'],
		[5, 66, 'A booking cannot be longer than 60 nights'],
		[366, 367, 'Check-in date cannot be more than 365 days ahead'],
	])('days %i–%i, as in a booking: %s', async (from, to, message) => {
		const { body } = await ask(dates(from, to)).expect(400);
		expect(body.message).toBe(message);
	});

	it('takes today, 60 nights and a day 365 days ahead', async () => {
		const id = await list();
		for (const query of [dates(0, 1), dates(5, 65), dates(365, 366)]) {
			expect(await found(query)).toEqual([id]);
		}
	});
});

describe('Pages of the listings (e2e)', () => {
	it.each(['', '/search', '/search?sort=dailyRate,asc', '/search?sort=name,desc'])(
		'/accommodations%s: listings saved at one moment are on one page each',
		async (path) => {
			const createdAt = ago(5);
			await prisma.accommodation.createMany({
				data: Array.from({ length: 60 }, (_, index) => ({
					// Mixed, so that the place in the table does not repeat the order of ids
					id: 1_000_000 + ((index * 7) % 60),
					name: 'Same',
					type: 'HOTEL' as const,
					status: 'PERMITTED' as const,
					city: 'Kyiv',
					dailyRate: 200,
					userId: owner.id,
					createdAt,
				})),
			});

			const ids: number[] = [];
			for (let page = 0; page < 6; page++) {
				const { body } = await request(app.getHttpServer())
					.get(`/accommodations${path}`)
					.query({ page, size: 10 })
					.expect(200);
				ids.push(...body.content.map(({ id }: { id: number }) => id));
			}
			expect(ids).toEqual([...new Set(ids)].sort((a, b) => b - a));
			expect(ids).toHaveLength(60);
		},
	);
});
