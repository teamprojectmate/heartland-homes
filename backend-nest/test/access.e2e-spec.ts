import type { NestExpressApplication } from '@nestjs/platform-express';
import type { User } from '@prisma/client';
import request from 'supertest';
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
type Route = [Method, string];

/** What a person without a token may open. Every other route has to answer 401. */
const OPEN_ROUTES = [
	'get /accommodations',
	'get /accommodations/:id',
	'get /accommodations/:id/booked-dates',
	'get /accommodations/search',
	'get /health',
	'post /auth/demo',
	'post /auth/login',
	'post /auth/logout',
	'post /auth/refresh',
	'post /auth/registration',
	'post /payments/webhook',
];
const MANAGER_ROUTES = [
	'delete /users/:id',
	'get /bookings',
	'get /users',
	'patch /accommodations/:id/status',
	'put /users/:id/role',
];

describe('Who may use the routes (e2e)', () => {
	let app: NestExpressApplication;
	let routes: Route[];

	beforeAll(async () => {
		app = await startTestApp();
		// Read from the app, so that a new route is closed or gets into the list on purpose
		const { router } = app.getHttpAdapter().getInstance();
		const layers = router.stack as { route?: { path: string; methods: Record<string, boolean> } }[];
		routes = layers.flatMap(({ route }) =>
			route
				? Object.keys(route.methods).map((method): Route => [method as Method, route.path])
				: [],
		);
		await clearDatabase(app);
	});

	afterAll(async () => {
		await app.close();
	});

	const statusOf = async ([method, path]: Route, header?: string) => {
		const call = request(app.getHttpServer())[method](path.replace(':id', '99999999'));
		if (header) call.set('Authorization', header);
		return (await call.send({})).status;
	};
	const withStatus = async (status: number, header?: string) => {
		const found: string[] = [];
		for (const route of routes) {
			if ((await statusOf(route, header)) === status) found.push(route.join(' '));
		}
		return found.sort();
	};

	it('every route is closed for a guest, except the list', async () => {
		const closed = await withStatus(401);
		const all = routes.map((route) => route.join(' '));
		// Refresh is open and answers 401 itself: there is no session
		const open = all.filter((route) => !closed.includes(route)).concat('post /auth/refresh');

		expect(all.length).toBeGreaterThan(20);
		expect(open.sort()).toEqual(OPEN_ROUTES);
	});

	it('routes of managers answer 403 to a customer', async () => {
		const customer = authHeader(app, await createUser(app, 'customer@test.com'));
		expect(await withStatus(403, customer)).toEqual(MANAGER_ROUTES);
	});

	it('a bad token is refused where a guest may come in, and not looked at on public routes', async () => {
		expect(await statusOf(['get', '/accommodations'], 'Bearer x')).toBe(401);
		expect(await statusOf(['get', '/health'], 'Bearer x')).toBe(200);
		expect(await statusOf(['post', '/auth/logout'], 'Bearer x')).toBe(200);
	});

	describe('customer B and the things of customer A', () => {
		let listing: number;
		let booking: number;
		let stranger: User;

		beforeAll(async () => {
			await clearDatabase(app);
			const owner = await createUser(app, 'a@test.com');
			stranger = await createUser(app, 'b@test.com');
			listing = (await createAccommodation(app, owner.id)).id;
			const prisma = app.get(PrismaService);
			booking = (
				await prisma.booking.create({
					data: {
						accommodationId: listing,
						userId: owner.id,
						checkInDate: new Date(dayIn(10)),
						checkOutDate: new Date(dayIn(12)),
						totalPrice: 400,
					},
				})
			).id;
			await prisma.payment.create({ data: { bookingId: booking, amount: 400 } });
		});

		const send = (method: Method, path: string, body?: object) =>
			request(app.getHttpServer())
				[method](path)
				.set('Authorization', authHeader(app, stranger))
				.send(body);

		it('cannot be read or changed', async () => {
			const calls: [number, Method, string, object?][] = [
				[403, 'get', `/bookings/${booking}`],
				[403, 'put', `/bookings/${booking}`, { status: 'CANCELED' }],
				[403, 'delete', `/bookings/${booking}`],
				[403, 'post', '/payments', { bookingId: booking }],
				[403, 'post', '/payments/check', { bookingId: booking }],
				[403, 'put', `/accommodations/${listing}`, { name: 'Mine' }],
				[403, 'delete', `/accommodations/${listing}`],
			];
			for (const [expected, method, path, body] of calls) {
				const { status } = await send(method, path, body);
				expect([status, method, path]).toEqual([expected, method, path]);
			}
		});

		it('are not in the lists of B', async () => {
			for (const path of ['/bookings/my', '/payments']) {
				expect((await send('get', path).expect(200)).body.content).toEqual([]);
			}
			expect((await send('get', '/accommodations/me').expect(200)).body).toEqual([]);
		});
	});
});
