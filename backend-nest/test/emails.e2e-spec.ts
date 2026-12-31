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
const PAGE_ID = 'cs_test_1';
const STRIPE_PAGE = `https://checkout.stripe.com/c/pay/${PAGE_ID}`;

describe('Who sees the emails of other people (e2e)', () => {
	let app: NestExpressApplication;
	let prisma: PrismaService;
	let people: Record<Viewer, User>;
	let listingId: number;
	let bookingId: number;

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
					totalPrice: 800,
				},
			});
		bookingId = (await createBooking(visitor.id, '06')).id;
		await createBooking(demoManager.id, '07');
		await prisma.payment.create({
			data: { bookingId, amount: 800, sessionUrl: STRIPE_PAGE, stripeSessionId: PAGE_ID },
		});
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
			users: sort(users.content),
			bookings: sort(bookings.content.map(({ user }: { user: User }) => user)),
		};
	};

	const emailsInOneBooking = async (who: Viewer) => {
		const path = `/bookings/${bookingId}`;
		const { body: read } = await send(who, 'get', path).expect(200);
		const { body: confirmed } = await send(who, 'put', path, { status: 'CONFIRMED' }).expect(200);
		const { body: canceled } = await send(who, 'put', path, { status: 'CANCELED' }).expect(200);
		return [read, confirmed, canceled].map(({ user }) => user.email);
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

	describe('the address of a Stripe page', () => {
		const SHOWN = { sessionUrl: STRIPE_PAGE, stripeSessionId: PAGE_ID };
		const HIDDEN = { sessionUrl: null, stripeSessionId: null };

		const expectPage = async (who: Viewer, page: object, list = '/bookings') => {
			const path = `/bookings/${bookingId}`;
			const { body: bookings } = await send(who, 'get', list).expect(200);
			const { body: booking } = await send(who, 'get', path).expect(200);
			const { body: payments } = await send(who, 'get', '/payments').expect(200);
			// The same status again changes nothing, and the answer is the whole booking
			const { body: changed } = await send(who, 'put', path, { status: 'PENDING' }).expect(200);
			const inList = bookings.content.find(({ id }: { id: number }) => id === bookingId);
			for (const payment of [
				inList.payment,
				booking.payment,
				changed.payment,
				...payments.content,
			]) {
				expect(payment).toMatchObject({ bookingId, status: 'PENDING', ...page });
			}
			expect(payments.content).toHaveLength(1);
		};

		it('goes to the guest', () => expectPage('visitor', SHOWN, '/bookings/my'));

		it.each(['demoManager', 'manager'] as const)('does not go to another person: %s', (who) =>
			expectPage(who, HIDDEN),
		);

		it('goes to a manager who booked for themselves', async () => {
			const { manager } = people;
			await prisma.booking.update({ where: { id: bookingId }, data: { userId: manager.id } });
			await expectPage('manager', SHOWN);
		});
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
			'/users': '/users',
			'/users/me': '/users/me',
		};
		expect(Object.keys(addresses).sort()).toEqual(routes);

		const calls: ['get' | 'put', string, object?][] = [
			...Object.values(addresses).map((path): ['get', string] => ['get', path]),
			['put', `/users/${people.visitor.id}/role`, { role: 'MANAGER' }],
			['put', `/bookings/${bookingId}`, { status: 'CONFIRMED' }],
		];
		const refused = `/users/${people.visitor.id}/role`;
		for (const [method, path, body] of calls) {
			const { status, text } = await send('demoManager', method, path, body);
			expect([path, status]).toEqual([path, path === refused ? 409 : 200]);
			const emails = (text.match(/[^\s"]+@[^\s"]+/g) ?? []).filter((email) => !email.includes('*'));
			expect([path, ...emails.filter((email) => email !== 'boss@demo.com')]).toEqual([path]);
		}
	});
});
