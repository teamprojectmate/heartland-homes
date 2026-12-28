import type { NestExpressApplication } from '@nestjs/platform-express';
import type { User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	startTestApp,
} from './test-app';

type Viewer = 'demoManager' | 'manager' | 'visitor';

const VISITOR_EMAIL = 'visitor@test.com';
const HIDDEN_EMAIL = 'v***@***';

describe('Who sees the emails of other people (e2e)', () => {
	let app: NestExpressApplication;
	let prisma: PrismaService;
	let people: Record<Viewer, User>;
	let listingId: number;
	let bookingId: number;
	let paymentId: number;

	beforeAll(async () => {
		app = await startTestApp();
		prisma = app.get(PrismaService);
	});

	afterAll(async () => {
		await app.close();
	});

	beforeEach(async () => {
		await clearDatabase(app);
		people = {
			demoManager: await createUser(app, 'boss@demo.com', 'MANAGER'),
			manager: await createUser(app, 'manager@test.com', 'MANAGER'),
			visitor: await createUser(app, VISITOR_EMAIL),
		};
		const { demoManager, visitor } = people;
		await prisma.user.update({ where: { id: demoManager.id }, data: { isDemo: true } });
		listingId = (await createAccommodation(app, visitor.id)).id;

		const createBooking = (userId: number, month: string) =>
			prisma.booking.create({
				data: {
					accommodationId: listingId,
					userId,
					isPractice: true,
					checkInDate: new Date(`2099-${month}-01`),
					checkOutDate: new Date(`2099-${month}-05`),
				},
			});
		bookingId = (await createBooking(visitor.id, '06')).id;
		await createBooking(demoManager.id, '07');
		paymentId = (await prisma.payment.create({ data: { bookingId, amount: 800 } })).id;
	});

	const send = (who: Viewer, method: 'get' | 'put', path: string, body?: object) =>
		request(app.getHttpServer())
			[method](path)
			.set('Authorization', authHeader(app, people[who]))
			.send(body);

	const emailsInLists = async (who: Viewer) => {
		const { body: users } = await send(who, 'get', '/users').expect(200);
		const { body: bookings } = await send(who, 'get', '/bookings').expect(200);
		const sort = (list: { email: string }[]) => list.map(({ email }) => email).sort();
		return {
			users: sort(users),
			bookings: sort(bookings.content.map(({ user }: { user: User }) => user)),
		};
	};

	/** The second change moves the booking out of "canceled", which goes through a transaction. */
	const emailsInOneBooking = async (who: Viewer) => {
		const path = `/bookings/${bookingId}`;
		const { body: read } = await send(who, 'get', path).expect(200);
		const { body: canceled } = await send(who, 'put', path, { status: 'CANCELED' }).expect(200);
		const { body: confirmed } = await send(who, 'put', path, { status: 'CONFIRMED' }).expect(200);
		return [read, canceled, confirmed].map(({ user }) => user.email);
	};

	it('the demo manager sees only its own', async () => {
		expect(await emailsInLists('demoManager')).toEqual({
			users: ['boss@demo.com', 'm***@***', HIDDEN_EMAIL],
			bookings: ['boss@demo.com', HIDDEN_EMAIL],
		});
		expect(await emailsInOneBooking('demoManager')).toEqual(Array(3).fill(HIDDEN_EMAIL));
	});

	it('the names stay', async () => {
		const { body } = await send('demoManager', 'get', `/bookings/${bookingId}`).expect(200);
		expect(body.user).toMatchObject({ id: people.visitor.id, firstName: 'Test', lastName: 'User' });
	});

	it('an ordinary manager sees all', async () => {
		expect(await emailsInLists('manager')).toEqual({
			users: ['boss@demo.com', 'manager@test.com', VISITOR_EMAIL],
			bookings: ['boss@demo.com', VISITOR_EMAIL],
		});
		expect(await emailsInOneBooking('manager')).toEqual(Array(3).fill(VISITOR_EMAIL));
	});

	it('no answer to the demo manager holds the email of another person', async () => {
		// Read from the app, so that a new route has to be added here
		const { router } = app.getHttpAdapter().getInstance();
		const routes = (router.stack as { route?: { path: string; methods: { get?: boolean } } }[])
			.flatMap(({ route }) => (route?.methods.get ? [route.path] : []))
			.sort();
		const addresses: Record<string, string> = {
			'/accommodations': '/accommodations',
			'/accommodations/:id': `/accommodations/${listingId}`,
			'/accommodations/:id/booked-dates': `/accommodations/${listingId}/booked-dates`,
			'/accommodations/me': '/accommodations/me',
			'/accommodations/search': '/accommodations/search',
			'/bookings': '/bookings',
			'/bookings/:id': `/bookings/${bookingId}`,
			'/bookings/my': '/bookings/my',
			'/health': '/health',
			'/payments': '/payments',
			'/payments/cancel': `/payments/cancel?id=${paymentId}`,
			'/users': '/users',
			'/users/me': '/users/me',
		};
		expect(Object.keys(addresses).sort()).toEqual(routes);

		const calls: ['get' | 'put', string, object?][] = [
			...Object.values(addresses).map((path): ['get', string] => ['get', path]),
			['put', `/users/${people.visitor.id}/role`, { role: 'MANAGER' }],
			['put', `/bookings/${bookingId}`, { status: 'CONFIRMED' }],
		];
		const refused = [`/users/${people.visitor.id}/role`, `/payments/cancel?id=${paymentId}`];
		for (const [method, path, body] of calls) {
			const { status, text } = await send('demoManager', method, path, body);
			expect([path, status]).toEqual([path, refused.includes(path) ? 409 : 200]);
			const emails = (text.match(/[^\s"]+@[^\s"]+/g) ?? []).filter((email) => !email.includes('*'));
			expect([path, ...emails.filter((email) => email !== 'boss@demo.com')]).toEqual([path]);
		}
	});
});
