import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Accommodation, Booking, Payment, User } from '@prisma/client';
import request from 'supertest';
import { seedListings } from '../prisma/seed-listings';
import { BOOKING_MESSAGES } from '../src/bookings/booking-rules';
import { DEMO_MESSAGES } from '../src/demo/demo.constants';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	dayIn,
	startTestApp,
} from './test-app';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Person = 'demoManager' | 'demoGuest' | 'manager' | 'visitor' | 'stranger';

let app: NestExpressApplication;
let prisma: PrismaService;

beforeAll(async () => {
	app = await startTestApp();
	prisma = app.get(PrismaService);
});

afterAll(async () => {
	await app.close();
});

beforeEach(async () => {
	await clearDatabase(app);
});

describe('What the public demo allows (e2e)', () => {
	let people: Record<Person, User>;
	let seeded: Accommodation;
	let practice: Accommodation;
	let visitorListing: Accommodation;
	let practiceBooking: Booking;
	let visitorBooking: Booking;
	let visitorPayment: Payment;

	const createBooking = (accommodationId: number, userId: number, isPractice = false) =>
		prisma.booking.create({
			data: {
				accommodationId,
				userId,
				isPractice,
				checkInDate: new Date('2099-06-01'),
				checkOutDate: new Date('2099-06-05'),
				totalPrice: 800,
			},
		});

	beforeEach(async () => {
		people = {
			demoManager: await createUser(app, 'demo-manager@test.com', 'MANAGER'),
			demoGuest: await createUser(app, 'demo-guest@test.com'),
			manager: await createUser(app, 'manager@test.com', 'MANAGER'),
			visitor: await createUser(app, 'visitor@test.com'),
			stranger: await createUser(app, 'stranger@test.com'),
		};
		await prisma.user.updateMany({
			where: { email: { startsWith: 'demo-' } },
			data: { isDemo: true },
		});
		const { demoManager, demoGuest, visitor } = people;
		seeded = await createAccommodation(app, demoManager.id, { demoKind: 'SEED' });
		practice = await createAccommodation(app, demoGuest.id, {
			demoKind: 'PRACTICE',
			status: 'REQUIRES_VERIFICATION',
		});
		visitorListing = await createAccommodation(app, visitor.id, {
			status: 'REQUIRES_VERIFICATION',
		});
		practiceBooking = await createBooking(seeded.id, demoGuest.id, true);
		visitorBooking = await createBooking(visitorListing.id, visitor.id);
		visitorPayment = await prisma.payment.create({
			data: { bookingId: visitorBooking.id, amount: 800 },
		});
	});

	const send = (who: Person, method: Method, path: string, body?: object) =>
		request(app.getHttpServer())
			[method](path)
			.set('Authorization', authHeader(app, people[who]))
			.send(body);

	const readAll = () =>
		Promise.all([
			prisma.user.findMany({ orderBy: { id: 'asc' } }),
			prisma.accommodation.findMany({ orderBy: { id: 'asc' } }),
			prisma.booking.findMany({ orderBy: { id: 'asc' } }),
			prisma.payment.findMany({ orderBy: { id: 'asc' } }),
		]);

	/** Every refusal has its text and leaves the whole database as it was. */
	const expectRefusal = async (
		who: Person,
		[method, path, body]: [Method, string, object?],
		message: string,
	) => {
		const before = await readAll();
		const response = await send(who, method, path, body);
		expect([method, path, response.status, response.body.message]).toEqual([
			method,
			path,
			409,
			message,
		]);
		expect(await readAll()).toEqual(before);
	};

	const listingChanges = (id: number): [Method, string, object?][] => [
		['put', `/accommodations/${id}`, { name: 'Spoiled' }],
		['put', `/accommodations/${id}`, { image: 'https://example.com/other.jpg' }],
		['put', `/accommodations/${id}`, { dailyRate: 1 }],
		['put', `/accommodations/${id}`, {}],
		['delete', `/accommodations/${id}`],
	];
	const statusChange = (id: number, status: string): [Method, string, object] => [
		'patch',
		`/accommodations/${id}/status`,
		{ status },
	];

	describe('users', () => {
		it.each<Person>(['visitor', 'stranger', 'manager', 'demoGuest', 'demoManager'])(
			'the demo manager cannot change the role of, or delete: %s',
			async (target) => {
				const path = `/users/${people[target].id}`;
				for (const role of ['MANAGER', 'CUSTOMER']) {
					await expectRefusal(
						'demoManager',
						['put', `${path}/role`, { role }],
						DEMO_MESSAGES.users,
					);
				}
				await expectRefusal('demoManager', ['delete', path], DEMO_MESSAGES.users);
			},
		);

		it.each<Person>(['demoGuest', 'demoManager'])(
			'an ordinary manager cannot change the role of, or delete: %s',
			async (target) => {
				const path = `/users/${people[target].id}`;
				await expectRefusal(
					'manager',
					['put', `${path}/role`, { role: 'CUSTOMER' }],
					DEMO_MESSAGES.account,
				);
				await expectRefusal('manager', ['delete', path], DEMO_MESSAGES.account);
			},
		);

		it.each<Person>(['demoGuest', 'demoManager'])('%s cannot rename itself', async (who) => {
			await expectRefusal(who, ['put', '/users/me', { firstName: 'X' }], DEMO_MESSAGES.account);
		});

		it('nobody can take the demo mark off or put it on', async () => {
			await send('visitor', 'put', '/users/me', { isDemo: true }).expect(400);
			await send('visitor', 'put', `/accommodations/${visitorListing.id}`, {
				demoKind: 'PRACTICE',
			}).expect(400);
			await send('visitor', 'put', `/bookings/${visitorBooking.id}`, {
				isPractice: true,
			}).expect(400);
		});

		it('the page learns which accounts are part of the demo', async () => {
			const { body: me } = await send('demoManager', 'get', '/users/me').expect(200);
			expect(me.isDemo).toBe(true);
			const { body: users } = await send('manager', 'get', '/users').expect(200);
			const marked = users.filter((user: User) => user.isDemo).map((user: User) => user.id);
			expect(marked.sort()).toEqual([people.demoManager.id, people.demoGuest.id].sort());
		});
	});

	describe('listings', () => {
		it.each<Person>(['demoManager', 'manager'])('a seeded one is closed for %s', async (who) => {
			for (const change of [
				...listingChanges(seeded.id),
				statusChange(seeded.id, 'REJECTED'),
				statusChange(seeded.id, 'PERMITTED'),
			]) {
				await expectRefusal(who, change, DEMO_MESSAGES.seedListing);
			}
		});

		it.each<Person>(['demoManager', 'manager', 'demoGuest'])(
			'the text, picture, price and delete of a practice one are closed for %s, also when approved',
			async (who) => {
				for (const status of ['REQUIRES_VERIFICATION', 'PERMITTED'] as const) {
					await prisma.accommodation.update({ where: { id: practice.id }, data: { status } });
					for (const change of listingChanges(practice.id)) {
						await expectRefusal(who, change, DEMO_MESSAGES.practiceListing);
					}
				}
			},
		);

		it.each<Person>(['demoManager', 'manager'])(
			'%s approves and rejects a practice one, but cannot send it back to wait',
			async (who) => {
				for (const status of ['PERMITTED', 'REJECTED', 'PERMITTED']) {
					const { body } = await send(who, ...statusChange(practice.id, status)).expect(200);
					expect(body.status).toBe(status);
				}
				await expectRefusal(
					who,
					statusChange(practice.id, 'REQUIRES_VERIFICATION'),
					DEMO_MESSAGES.practiceListing,
				);
			},
		);

		it("the demo manager cannot touch a visitor's listing", async () => {
			for (const change of [
				...listingChanges(visitorListing.id),
				statusChange(visitorListing.id, 'PERMITTED'),
				statusChange(visitorListing.id, 'REJECTED'),
			]) {
				await expectRefusal('demoManager', change, DEMO_MESSAGES.rows);
			}
		});

		it('the demo manager adds a listing, but cannot approve, change or delete it', async () => {
			const { body: added } = await send('demoManager', 'post', '/accommodations', {
				name: 'Added in the demo',
				type: 'HOUSE',
				city: 'Kyiv',
				dailyRate: 100,
				amenities: ['WiFi'],
			}).expect(201);

			for (const change of [statusChange(added.id, 'PERMITTED'), ...listingChanges(added.id)]) {
				await expectRefusal('demoManager', change, DEMO_MESSAGES.rows);
			}
			await request(app.getHttpServer()).get(`/accommodations/${added.id}`).expect(404);
		});

		it('an ordinary manager and the owner still manage an ordinary listing', async () => {
			const path = `/accommodations/${visitorListing.id}`;
			await send('manager', 'patch', `${path}/status`, { status: 'PERMITTED' }).expect(200);
			await send('manager', 'put', path, { dailyRate: 300 }).expect(200);
			await send('visitor', 'put', path, { dailyRate: 400 }).expect(200);
			await send('manager', 'delete', path).expect(409);
			await prisma.payment.delete({ where: { id: visitorPayment.id } });
			await send('manager', 'delete', `/bookings/${visitorBooking.id}`).expect(200);
			await send('manager', 'delete', path).expect(200);
		});
	});

	describe('bookings and payments', () => {
		const bookingChanges = (id: number): [Method, string, object?][] => [
			['put', `/bookings/${id}`, { checkInDate: '2099-07-01', checkOutDate: '2099-07-05' }],
			['put', `/bookings/${id}`, { status: 'CONFIRMED', checkOutDate: '2099-06-08' }],
			['put', `/bookings/${id}`, {}],
			['put', `/bookings/${id}`, { status: null }],
			['delete', `/bookings/${id}`],
		];

		it('the demo manager changes only the status of a practice booking', async () => {
			const path = `/bookings/${practiceBooking.id}`;
			for (const status of ['CONFIRMED', 'COMPLETED']) {
				const { body } = await send('demoManager', 'put', path, { status }).expect(200);
				expect(body.status).toBe(status);
			}
			await expectRefusal(
				'demoManager',
				['put', path, { status: 'CANCELED' }],
				BOOKING_MESSAGES.status,
			);
			for (const change of bookingChanges(practiceBooking.id)) {
				await expectRefusal('demoManager', change, DEMO_MESSAGES.rows);
			}
		});

		it('the demo manager can still add a booking', async () => {
			const { body } = await send('demoManager', 'post', '/bookings', {
				accommodationId: seeded.id,
				checkInDate: dayIn(30),
				checkOutDate: dayIn(34),
			}).expect(201);
			expect(body.isPractice).toBe(false);
		});

		it("the demo manager cannot touch a visitor's booking, nor its own", async () => {
			const own = await createBooking(practice.id, people.demoManager.id);
			for (const { id } of [visitorBooking, own]) {
				for (const change of bookingChanges(id)) {
					await expectRefusal('demoManager', change, DEMO_MESSAGES.rows);
				}
				await expectRefusal(
					'demoManager',
					['put', `/bookings/${id}`, { status: 'CANCELED' }],
					DEMO_MESSAGES.rows,
				);
			}
		});

		it("the demo manager cannot cancel a visitor's payment, the visitor can", async () => {
			const path = `/payments/cancel?id=${visitorPayment.id}`;
			await expectRefusal('demoManager', ['get', path], DEMO_MESSAGES.payment);

			const { body } = await send('visitor', 'get', path).expect(200);
			expect(body.status).toBe('CANCELED');
		});

		it('the demo manager cancels its own payment', async () => {
			const own = await createBooking(practice.id, people.demoManager.id);
			const payment = await prisma.payment.create({ data: { bookingId: own.id, amount: 800 } });
			await send('demoManager', 'get', `/payments/cancel?id=${payment.id}`).expect(200);
		});

		it('an ordinary manager and the customer still manage an ordinary booking', async () => {
			const path = `/bookings/${visitorBooking.id}`;
			await send('manager', 'put', path, { status: 'CONFIRMED' }).expect(200);
			await send('visitor', 'put', path, { status: 'CANCELED' }).expect(200);
			await send('manager', 'delete', path).expect(409);
			await prisma.payment.delete({ where: { id: visitorPayment.id } });
			await send('manager', 'delete', path).expect(200);
		});

		it('the demo guest manages its own booking like any customer', async () => {
			const path = `/bookings/${practiceBooking.id}`;
			await send('demoGuest', 'put', path, { status: 'CANCELED' }).expect(200);
			await send('demoGuest', 'delete', path).expect(200);
		});
	});

	it('someone without rights still gets 403, not a text about the demo', async () => {
		const calls: [Method, string, object?][] = [
			['put', `/users/${people.demoGuest.id}/role`, { role: 'MANAGER' }],
			['delete', `/users/${people.demoGuest.id}`],
			...listingChanges(seeded.id),
			...listingChanges(practice.id),
			statusChange(seeded.id, 'REJECTED'),
			statusChange(practice.id, 'PERMITTED'),
			['put', `/bookings/${practiceBooking.id}`, { status: 'CANCELED' }],
			['delete', `/bookings/${practiceBooking.id}`],
			['get', `/payments/cancel?id=${visitorPayment.id}`],
		];
		for (const [method, path, body] of calls) {
			const { status } = await send('stranger', method, path, body);
			expect([method, path, status]).toEqual([method, path, 403]);
		}
	});
});

describe('The migration marks the rows that the old seed created (e2e)', () => {
	const migration = readFileSync(
		join(__dirname, '../prisma/migrations/20261228120000_add_demo_marks/migration.sql'),
		'utf8',
	);
	const updates = migration.match(/^UPDATE[^;]+;/gm) ?? [];

	it('and no others', async () => {
		const admin = await createUser(app, 'admin@booking.com', 'MANAGER');
		await createUser(app, 'john.doe@booking.com');
		await createUser(app, 'jane.smith@booking.com');
		const visitor = await createUser(app, 'visitor@test.com');
		for (const { name } of seedListings) {
			await createAccommodation(app, admin.id, { name });
		}
		await createAccommodation(app, admin.id, { name: 'Added in the demo' });
		await createAccommodation(app, visitor.id, { name: seedListings[0]?.name });

		expect(updates).toHaveLength(2);
		for (const update of updates) await prisma.$executeRawUnsafe(update);

		const marked = await prisma.accommodation.findMany({ where: { demoKind: { not: null } } });
		expect(marked.map(({ name }) => name).sort()).toEqual(seedListings.map((l) => l.name).sort());
		expect(marked.every((l) => l.demoKind === 'SEED' && l.userId === admin.id)).toBe(true);
		const users = await prisma.user.findMany({ where: { isDemo: false } });
		expect(users.map(({ id }) => id)).toEqual([visitor.id]);
	});
});
