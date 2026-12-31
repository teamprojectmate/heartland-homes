import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AccommodationStatus, BookingStatus, PaymentStatus, Role, User } from '@prisma/client';
import request from 'supertest';
import { kyivDay } from '../src/common/calendar';
import { PRACTICE_GUESTS } from '../src/demo/practice-rows';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	clearDatabase,
	createAccommodation,
	createUser,
	expectWaiting,
	inOrder,
	startTestApp,
} from './test-app';

const SIGN_IN_LIMIT = 10;
const MS_PER_DAY = 1000 * 60 * 60 * 24;
const PROFILE = ['createdAt', 'email', 'firstName', 'id', 'isDemo', 'lastName', 'role'];
const ALL_STATUSES = ['CANCELED', 'CONFIRMED', 'PENDING'];

let app: NestExpressApplication;
let prisma: PrismaService;
let guest: User;
let manager: User;
let visitor: User;
let listingIds: number[];

// The limit counts the requests of one app, so every test has its own
beforeEach(async () => {
	app = await startTestApp();
	prisma = app.get(PrismaService);
	await clearDatabase(app);
	manager = await createUser(app, 'boss@demo.com', 'MANAGER');
	guest = await createUser(app, 'guest@demo.com');
	await createUser(app, 'second-guest@demo.com');
	await prisma.user.updateMany({ data: { isDemo: true } });
	visitor = await createUser(app, 'visitor@test.com');
	await createUser(app, 'manager@test.com', 'MANAGER');
	listingIds = [];
	for (let index = 0; index < 4; index++) {
		listingIds.push((await createAccommodation(app, manager.id, { demoKind: 'SEED' })).id);
	}
});

afterEach(async () => {
	jest.restoreAllMocks();
	await app.close();
});

const signIn = (role: unknown = 'MANAGER') =>
	request(app.getHttpServer()).post('/auth/demo').send({ role });
const lastRestore = async () => (await prisma.demoRestore.findFirstOrThrow()).restoredOn;
const practiceListings = () =>
	prisma.accommodation.findMany({ where: { demoKind: 'PRACTICE' }, orderBy: { id: 'asc' } });
const practiceBookings = () =>
	prisma.booking.findMany({ where: { isPractice: true }, orderBy: { id: 'asc' } });
const nextDay = () =>
	prisma.demoRestore.updateMany({
		data: { restoredOn: new Date(kyivDay(new Date()).getTime() - MS_PER_DAY) },
	});

const createBooking = (accommodationId: number, userId: number, from: Date, days: number) =>
	prisma.booking.create({
		data: {
			accommodationId,
			userId,
			checkInDate: from,
			checkOutDate: new Date(from.getTime() + days * MS_PER_DAY),
			totalPrice: 200 * days,
		},
	});

/** The same rule as in booking, asked from the database. */
const countOverlaps = async () => {
	const [row] = await prisma.$queryRaw<{ count: number }[]>`
		SELECT count(*)::int AS count FROM bookings a JOIN bookings b
		ON a.id < b.id AND a."accommodationId" = b."accommodationId"
		AND a."checkInDate" < b."checkOutDate" AND b."checkInDate" < a."checkOutDate"
		WHERE a.status <> 'CANCELED' AND b.status <> 'CANCELED'`;
	return row?.count;
};

/** The row can be locked at once, and nothing outlives the transaction. */
const expectNoLocks = async () => {
	const rows = await prisma.$queryRaw<
		unknown[]
	>`SELECT id FROM demo_restore FOR UPDATE SKIP LOCKED`;
	const [locks] = await prisma.$queryRaw<{ count: number }[]>`
		SELECT count(*)::int AS count FROM pg_locks WHERE locktype = 'advisory'
		AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
	expect([rows.length, locks?.count]).toEqual([1, 0]);
};

describe('Demo sign-in (e2e)', () => {
	it.each<[Role, () => User]>([
		['CUSTOMER', () => guest],
		['MANAGER', () => manager],
	])('%s: opens the demo account with working tokens', async (role, account) => {
		const { body, headers } = await signIn(role).expect(200);
		const cookie = headers['set-cookie']?.[0] ?? '';
		expect(Object.keys(body).sort()).toEqual(['token', 'user']);
		expect(body.user).toMatchObject({ id: account().id, role });
		// The whole row of the account holds its password
		expect(Object.keys(body.user).sort()).toEqual(PROFILE);

		const me = await request(app.getHttpServer())
			.get('/users/me')
			.set('Authorization', `Bearer ${body.token}`)
			.expect(200);
		expect(me.body).toMatchObject({ id: account().id, isDemo: true });
		await request(app.getHttpServer())
			.post('/auth/refresh')
			.set('Cookie', cookie)
			.send({})
			.expect(200);
	});

	it('ends the session that this browser had', async () => {
		const first = await signIn('CUSTOMER').expect(200);
		await signIn('MANAGER')
			.set('Cookie', first.headers['set-cookie']?.[0] ?? '')
			.expect(200);

		await request(app.getHttpServer())
			.get('/users/me')
			.set('Authorization', `Bearer ${first.body.token}`)
			.expect(401);
	});

	it.each([['ADMIN'], [undefined], [['MANAGER']], [{ not: 'CUSTOMER' }]])(
		'refuses the role %j',
		async (role) => {
			await request(app.getHttpServer()).post('/auth/demo').send({ role }).expect(400);
			expect(await lastRestore()).toBeNull();
		},
	);

	it('never opens an ordinary account', async () => {
		await prisma.user.updateMany({ data: { isDemo: false } });
		for (const role of ['CUSTOMER', 'MANAGER']) {
			const { body } = await signIn(role).expect(404);
			expect(body.token).toBeUndefined();
		}
	});

	it('has the same limit as the ordinary sign-in', async () => {
		for (let index = 0; index < SIGN_IN_LIMIT; index++) {
			await signIn().expect(200);
		}
		await signIn().expect(429);
	});
});

describe('The practice rows (e2e)', () => {
	it('the first sign-in brings a listing to approve and a booking in each status of the future', async () => {
		await signIn().expect(200);

		expect(await practiceListings()).toMatchObject([
			{ status: 'REQUIRES_VERIFICATION', userId: guest.id },
		]);
		const bookings = await practiceBookings();
		expect(bookings.map(({ status }) => status).sort()).toEqual(ALL_STATUSES);
		expect(new Set(bookings.map(({ accommodationId }) => accommodationId)).size).toBe(
			ALL_STATUSES.length,
		);

		const today = kyivDay(new Date());
		const listings = await prisma.accommodation.findMany();
		const rates = new Map(listings.map(({ id, dailyRate }) => [id, dailyRate]));
		for (const { userId, checkInDate, ...booking } of bookings) {
			// Each practice booking is for three nights
			expect(booking.totalPrice).toEqual(rates.get(booking.accommodationId)?.mul(3));
			expect(userId).toBe(guest.id);
			expect(booking.guests).toBe(PRACTICE_GUESTS);
			expect(checkInDate > today).toBe(true);
		}
		expect(await lastRestore()).toEqual(today);
		await expectNoLocks();
	});

	it('the demo manager can use them', async () => {
		const { body } = await signIn().expect(200);
		const [listing] = await practiceListings();
		const server = request(app.getHttpServer());

		await server
			.patch(`/accommodations/${listing?.id}/status`)
			.set('Authorization', `Bearer ${body.token}`)
			.send({ status: 'PERMITTED' })
			.expect(200);
		const next: Partial<Record<BookingStatus, BookingStatus>> = {
			PENDING: 'CONFIRMED',
			CONFIRMED: 'COMPLETED',
		};
		for (const { id, status } of await practiceBookings()) {
			// The canceled one stays as it is until the next restore
			await server
				.put(`/bookings/${id}`)
				.set('Authorization', `Bearer ${body.token}`)
				.send({ status: next[status] ?? 'PENDING' })
				.expect(next[status] ? 200 : 409);
		}
	});

	it('several sign-ins at once restore once', async () => {
		await Promise.all(
			['CUSTOMER', 'MANAGER', 'CUSTOMER', 'MANAGER'].map((r) => signIn(r).expect(200)),
		);

		expect(await practiceListings()).toHaveLength(1);
		expect(await practiceBookings()).toHaveLength(ALL_STATUSES.length);
	});

	it('a sign-in does not wait for a restore that is still running', async () => {
		let finish = () => {};
		const finished = new Promise<void>((resolve) => {
			finish = resolve;
		});
		let isLocked = () => {};
		const locked = new Promise<void>((resolve) => {
			isLocked = resolve;
		});
		const running = prisma.$transaction(async (tx) => {
			await tx.$queryRaw`SELECT id FROM demo_restore FOR UPDATE`;
			isLocked();
			await finished;
		});
		await locked;
		try {
			await signIn().timeout(3000).expect(200);
			expect(await practiceBookings()).toEqual([]);
		} finally {
			finish();
			await running;
		}
	});

	it('the second sign-in of the day changes nothing, the next day restores', async () => {
		await signIn().expect(200);
		await prisma.accommodation.updateMany({
			where: { demoKind: 'PRACTICE' },
			data: { status: 'PERMITTED' },
		});
		const [moved, deleted] = await practiceBookings();
		await prisma.booking.update({
			where: { id: moved?.id },
			data: {
				status: 'COMPLETED',
				checkInDate: new Date('2099-01-01'),
				checkOutDate: new Date('2099-01-02'),
			},
		});
		await prisma.booking.delete({ where: { id: deleted?.id } });
		const before = [await practiceListings(), await practiceBookings()];

		await signIn().expect(200);
		expect([await practiceListings(), await practiceBookings()]).toEqual(before);

		await nextDay();
		await signIn().expect(200);
		expect(await practiceListings()).toMatchObject([
			{ id: before[0]?.[0]?.id, status: 'REQUIRES_VERIFICATION' },
		]);
		const bookings = await practiceBookings();
		expect(bookings.map(({ status }) => status).sort()).toEqual(ALL_STATUSES);
		expect(bookings.every(({ checkInDate }) => checkInDate < new Date('2099-01-01'))).toBe(true);
	});

	it('takes only free dates and leaves the rows of visitors as they were', async () => {
		const today = kyivDay(new Date());
		const own = await createAccommodation(app, visitor.id, { status: 'REJECTED' });
		for (const id of listingIds) {
			await createBooking(id, visitor.id, new Date(today.getTime() - 20 * MS_PER_DAY), 50);
		}
		// Made by a visitor through the same demo account
		await createBooking(own.id, guest.id, today, 3);
		const readVisitors = () =>
			Promise.all([
				prisma.accommodation.findMany({ where: { demoKind: null }, orderBy: { id: 'asc' } }),
				prisma.booking.findMany({ where: { isPractice: false }, orderBy: { id: 'asc' } }),
				prisma.accommodation.findMany({ where: { demoKind: 'SEED' }, orderBy: { id: 'asc' } }),
			]);
		const before = await readVisitors();

		await signIn().expect(200);
		await nextDay();
		await signIn().expect(200);

		expect(await practiceBookings()).toHaveLength(ALL_STATUSES.length);
		expect(await countOverlaps()).toBe(0);
		expect(await readVisitors()).toEqual(before);
	});

	it('a practice booking with a payment becomes an ordinary one, a new one takes its place', async () => {
		await signIn().expect(200);
		const paid = (await practiceBookings()).find(({ status }) => status === 'PENDING');
		const payment = await prisma.payment.create({
			data: {
				bookingId: paid?.id ?? 0,
				amount: 600,
				stripeSessionId: 'cs_test_1',
				sessionUrl: 'https://checkout.stripe.com/1',
			},
		});

		await nextDay();
		await signIn().expect(200);

		expect(await prisma.booking.findUnique({ where: { id: paid?.id } })).toMatchObject({
			isPractice: false,
			status: 'PENDING',
			checkInDate: paid?.checkInDate,
			checkOutDate: paid?.checkOutDate,
		});
		expect(await prisma.payment.findMany()).toEqual([payment]);
		const bookings = await practiceBookings();
		expect(bookings.map(({ status }) => status).sort()).toEqual(ALL_STATUSES);
		expect(await countOverlaps()).toBe(0);
	});

	it.each<[BookingStatus, PaymentStatus, BookingStatus]>([
		['CONFIRMED', 'PENDING', 'PENDING'],
		['CONFIRMED', 'FAILED', 'PENDING'],
		['CONFIRMED', 'CANCELED', 'PENDING'],
		['COMPLETED', 'PENDING', 'PENDING'],
		['CONFIRMED', 'PAID', 'CONFIRMED'],
		['COMPLETED', 'PAID', 'COMPLETED'],
		['COMPLETED', 'REFUNDED', 'COMPLETED'],
		['CANCELED', 'CANCELED', 'CANCELED'],
	])('a practice booking %s with a payment %s stays as %s', async (status, payment, expected) => {
		await signIn().expect(200);
		const [booking] = await practiceBookings();
		await prisma.booking.update({
			where: { id: booking?.id },
			data: { status, payment: { create: { amount: 600, status: payment } } },
		});

		await nextDay();
		await signIn().expect(200);

		expect(await prisma.booking.findUnique({ where: { id: booking?.id } })).toMatchObject({
			isPractice: false,
			status: expected,
		});
	});

	it('an ordinary booking that is confirmed before its payment is finished stays confirmed', async () => {
		const listing = await createAccommodation(app, visitor.id);
		const { id } = await createBooking(listing.id, visitor.id, kyivDay(new Date()), 3);
		await prisma.booking.update({
			where: { id },
			data: { status: 'CONFIRMED', payment: { create: { amount: 600 } } },
		});

		await signIn().expect(200);
		await nextDay();
		await signIn().expect(200);

		expect(await prisma.booking.findUnique({ where: { id } })).toMatchObject({
			isPractice: false,
			status: 'CONFIRMED',
		});
	});

	it('a click of the demo manager during the restore does not confirm an unpaid booking', async () => {
		const { body } = await signIn().expect(200);
		const [booking] = await practiceBookings();
		const id = booking?.id ?? 0;
		await prisma.payment.create({ data: { bookingId: id, amount: 600 } });
		await nextDay();

		const confirm = () =>
			request(app.getHttpServer())
				.put(`/bookings/${id}`)
				.set('Authorization', `Bearer ${body.token}`)
				.send({ status: 'CONFIRMED' });
		expect(await inOrder(prisma, 'bookings', id, [signIn, confirm])).toEqual([200, 409]);

		expect(await prisma.booking.findUnique({ where: { id } })).toMatchObject({
			isPractice: false,
			status: 'PENDING',
		});
	});

	it('the dates of a stay that was completed without its money become free', async () => {
		await signIn().expect(200);
		const [booking] = await practiceBookings();
		const accommodationId = booking?.accommodationId ?? 0;
		await prisma.booking.update({
			where: { id: booking?.id },
			data: {
				status: 'COMPLETED',
				createdAt: new Date(Date.now() - MS_PER_DAY),
				payment: { create: { amount: 600 } },
			},
		});
		await nextDay();
		await signIn().expect(200);
		// Only the old one: the restore has put new practice bookings on other dates
		await prisma.booking.deleteMany({ where: { isPractice: true } });

		const { body } = await request(app.getHttpServer())
			.get(`/accommodations/${accommodationId}/booked-dates`)
			.expect(200);

		expect(body).toEqual([]);
		expect(await prisma.booking.findUnique({ where: { id: booking?.id } })).toMatchObject({
			status: 'CANCELED',
		});
	});

	it('deletes what visitors added in the demo accounts, except approved and booked listings', async () => {
		const today = kyivDay(new Date());
		const add = (userId: number, status: AccommodationStatus) =>
			createAccommodation(app, userId, { status });
		await add(guest.id, 'REQUIRES_VERIFICATION');
		await add(guest.id, 'REJECTED');
		await add(manager.id, 'REQUIRES_VERIFICATION');
		const approved = await add(guest.id, 'PERMITTED');
		const booked = await add(guest.id, 'REJECTED');
		await createBooking(booked.id, visitor.id, today, 3);
		const ofVisitor = await add(visitor.id, 'REQUIRES_VERIFICATION');

		await signIn().expect(200);

		const left = await prisma.accommodation.findMany({
			where: { demoKind: null },
			orderBy: { id: 'asc' },
		});
		expect(left.map(({ id }) => id)).toEqual([approved.id, booked.id, ofVisitor.id]);
		expect(await prisma.accommodation.count({ where: { demoKind: 'SEED' } })).toBe(4);
		expect(await prisma.booking.count({ where: { isPractice: false } })).toBe(1);
	});

	it('a listing that is booked during the restore stays with its booking', async () => {
		const listing = await createAccommodation(app, guest.id, { status: 'REJECTED' });
		let restoring: Promise<unknown> = Promise.resolve();
		await prisma.$transaction(async (tx) => {
			await tx.$queryRaw`SELECT id FROM accommodations WHERE id = ${listing.id} FOR UPDATE`;
			restoring = signIn().expect(200).then();
			await expectWaiting(prisma, 1);
			await tx.booking.create({
				data: {
					accommodationId: listing.id,
					userId: visitor.id,
					checkInDate: new Date('2027-01-01'),
					checkOutDate: new Date('2027-01-04'),
					totalPrice: 600,
				},
			});
		});
		await restoring;

		expect(await prisma.booking.count({ where: { accommodationId: listing.id } })).toBe(1);
	});

	it('a sign-in does not wait long for a listing that somebody holds', async () => {
		const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
		const listing = await createAccommodation(app, guest.id, { status: 'REJECTED' });
		await prisma.$transaction(
			async (tx) => {
				await tx.$queryRaw`SELECT id FROM accommodations WHERE id = ${listing.id} FOR UPDATE`;
				await signIn().timeout(5000).expect(200);
			},
			{ timeout: 10_000 },
		);
		expect(logged).toHaveBeenCalledWith(
			'Practice rows were not restored',
			expect.stringContaining('55P03'),
		);
		expect(await lastRestore()).toBeNull();

		await signIn().expect(200);
		expect(await practiceBookings()).toHaveLength(ALL_STATUSES.length);
	}, 15_000);

	it('a payment that starts during the restore keeps its booking', async () => {
		await signIn().expect(200);
		const booking = (await practiceBookings()).find(({ status }) => status === 'PENDING');
		await nextDay();

		let restoring: Promise<unknown> = Promise.resolve();
		await prisma.$transaction(async (tx) => {
			await tx.payment.create({ data: { bookingId: booking?.id ?? 0, amount: 600 } });
			restoring = signIn().expect(200).then();
			await expectWaiting(prisma, 1);
		});
		await restoring;

		expect(await prisma.payment.count()).toBe(1);
		expect(await prisma.booking.findUnique({ where: { id: booking?.id } })).toMatchObject({
			isPractice: false,
		});
		expect(await practiceBookings()).toHaveLength(ALL_STATUSES.length);
	});

	it('one listing with free dates is enough for all of them', async () => {
		const today = kyivDay(new Date());
		const [free, ...others] = listingIds;
		await prisma.accommodation.deleteMany({ where: { id: { in: others } } });
		await createBooking(free ?? 0, visitor.id, today, 20);

		await signIn().expect(200);

		expect(await practiceBookings()).toHaveLength(ALL_STATUSES.length);
		expect(await countOverlaps()).toBe(0);
	});

	it('waits for a booking that is being made and does not take its dates', async () => {
		const today = kyivDay(new Date());
		const [id = 0] = listingIds;
		let restoring: Promise<unknown> = Promise.resolve();
		await prisma.$transaction(async (tx) => {
			await tx.$queryRaw`SELECT id FROM accommodations WHERE id = ${id} FOR UPDATE`;
			restoring = signIn().expect(200).then();
			await expectWaiting(prisma, 1);
			await tx.booking.create({
				data: {
					accommodationId: id,
					userId: visitor.id,
					checkInDate: new Date(today.getTime() + 7 * MS_PER_DAY),
					checkOutDate: new Date(today.getTime() + 10 * MS_PER_DAY),
					totalPrice: 600,
				},
			});
		});
		await restoring;

		expect(await practiceBookings()).toHaveLength(ALL_STATUSES.length);
		expect(await countOverlaps()).toBe(0);
	});

	it('restores the rest when visitors have booked everything for years', async () => {
		const warned = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
		for (const id of listingIds) {
			await createBooking(id, visitor.id, kyivDay(new Date()), 1000);
		}

		await signIn().expect(200);

		expect(await practiceListings()).toHaveLength(1);
		expect(await practiceBookings()).toEqual([]);
		expect(warned.mock.calls).toEqual(
			['PENDING', 'CONFIRMED', 'CANCELED'].map((status) => [
				`No free dates for a practice booking: ${status}`,
			]),
		);
		expect(await lastRestore()).not.toBeNull();
	});

	it('a new day starts at midnight in Kyiv, not in UTC', async () => {
		const signInAt = async (now: string) => {
			// Only the clock: the server and the database need real timers
			jest.useFakeTimers({
				now: new Date(now),
				doNotFake: [
					'hrtime',
					'nextTick',
					'performance',
					'queueMicrotask',
					'setImmediate',
					'clearImmediate',
					'setInterval',
					'clearInterval',
					'setTimeout',
					'clearTimeout',
				],
			});
			try {
				await signIn().expect(200);
			} finally {
				jest.useRealTimers();
			}
			return lastRestore();
		};
		expect(await signInAt('2027-07-10T20:59:00Z')).toEqual(new Date('2027-07-10'));
		expect(await signInAt('2027-07-10T21:00:00Z')).toEqual(new Date('2027-07-11'));
	});
});

describe('A restore that fails in the middle (e2e)', () => {
	const breakBookings = async () => {
		await prisma.$executeRaw`
			CREATE FUNCTION fail_practice() RETURNS trigger AS $$
			BEGIN RAISE EXCEPTION 'broken on purpose'; END $$ LANGUAGE plpgsql`;
		await prisma.$executeRaw`
			CREATE TRIGGER fail_practice BEFORE INSERT ON bookings FOR EACH ROW
			WHEN (NEW.status = 'CANCELED') EXECUTE FUNCTION fail_practice()`;
	};
	const repairBookings = () => prisma.$executeRaw`DROP FUNCTION IF EXISTS fail_practice CASCADE`;

	afterEach(async () => {
		await repairBookings();
	});

	it('is logged, leaves nothing behind and is tried again by the next sign-in', async () => {
		const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
		await breakBookings();

		const { body } = await signIn().expect(200);
		expect(body.token).toEqual(expect.any(String));
		expect(logged).toHaveBeenCalledWith(
			'Practice rows were not restored',
			expect.stringContaining('P0001'),
		);
		expect([await practiceListings(), await practiceBookings()]).toEqual([[], []]);
		expect(await lastRestore()).toBeNull();
		await expectNoLocks();

		await repairBookings();
		await signIn().expect(200);
		expect(await practiceListings()).toHaveLength(1);
		expect(await practiceBookings()).toHaveLength(ALL_STATUSES.length);
	});
});
