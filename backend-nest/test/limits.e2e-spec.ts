import type { NestExpressApplication } from '@nestjs/platform-express';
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

const MINUTE_MS = 60_000;
const SECRET = 'c'.repeat(64);
const VERCEL = '198.51.100.9';
const VISITOR = '203.0.113.7';

/** [a minute, an hour]. The other routes have the usual limit. */
const OWN_LIMITS: Record<string, [string | undefined, string?]> = {
	'get /health': [undefined],
	'post /payments/webhook': [undefined],
	'post /accommodations': ['10', '10'],
	'post /auth/demo': ['10'],
	'post /auth/login': ['10'],
	'post /auth/refresh': ['60'],
	'post /auth/registration': ['10'],
	'post /bookings': ['10', '20'],
	'post /payments': ['10'],
	'post /payments/check': ['30'],
};

type Headers = Record<string, string>;

describe('Limits of requests (e2e)', () => {
	let app: NestExpressApplication;

	beforeAll(async () => {
		process.env['VISITOR_PROXY_SECRET'] = SECRET;
		app = await startTestApp();
	});

	afterAll(async () => {
		delete process.env['VISITOR_PROXY_SECRET'];
		await app.close();
	});

	beforeEach(() => clearDatabase(app));
	afterEach(() => {
		jest.restoreAllMocks();
	});

	const signIn = (headers: Headers) =>
		request(app.getHttpServer()).post('/auth/login').set(headers).send({});
	const throughSite = (address: string, secret = SECRET): Headers => ({
		'X-Heartland-Proxy-Secret': secret,
		'X-Heartland-Visitor-Address': address,
		'CF-Connecting-IP': VERCEL,
	});
	const remaining = async (headers: Headers) =>
		Number((await signIn(headers)).headers['x-ratelimit-remaining']);
	const moveTime = (ms: number) => {
		const now = Date.now();
		jest.spyOn(Date, 'now').mockImplementation(() => now + ms);
	};

	it('every route has the limit of the list or the usual one', async () => {
		const { router } = app.getHttpAdapter().getInstance();
		const layers = router.stack as { route?: { path: string; methods: Record<string, boolean> } }[];
		const found: Record<string, unknown> = {};
		const expected: Record<string, unknown> = {};
		for (const { route } of layers) {
			const [method] = Object.keys(route?.methods ?? {});
			if (!route || !method) continue;
			const name = `${method} ${route.path}`;
			const call = request(app.getHttpServer())[method as 'get'](route.path.replace(':id', '1'));
			const { headers } = await call.send({});
			found[name] = [headers['x-ratelimit-limit'], headers['x-ratelimit-limit-hour']];
			const [minute, hour] = OWN_LIMITS[name] ?? ['120'];
			expected[name] = [minute, hour];
		}

		expect(Object.keys(found)).toEqual(expect.arrayContaining(Object.keys(OWN_LIMITS)));
		expect(found).toEqual(expected);
	});

	it('refuses the 11th sign-in of a minute, says when to come back and lets others in', async () => {
		for (let attempt = 1; attempt <= 10; attempt++) await signIn(throughSite(VISITOR)).expect(400);

		moveTime(MINUTE_MS / 2);
		for (let attempt = 11; attempt <= 13; attempt++) {
			const refused = await signIn(throughSite(VISITOR)).expect(429);
			expect(refused.body).toMatchObject({ statusCode: 429, message: 'Too many requests' });
			expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
			expect(Number(refused.headers['retry-after'])).toBeLessThanOrEqual(30);
		}
		await signIn(throughSite('203.0.113.8')).expect(400);
		await request(app.getHttpServer())
			.post('/auth/demo')
			.set(throughSite(VISITOR))
			.send({})
			.expect(400);

		// A minute after the counted ones: the refused ones did not make the wait longer
		jest.restoreAllMocks();
		moveTime(MINUTE_MS);
		await signIn(throughSite(VISITOR)).expect(400);
	});

	it.each<[string, Headers]>([
		['X-Forwarded-For', { 'X-Forwarded-For': '8.8.8.8' }],
		['X-Real-IP', { 'X-Real-IP': '8.8.8.8' }],
		['a visitor without the secret', { 'X-Heartland-Visitor-Address': '8.8.8.8' }],
		['a visitor with a wrong secret', throughSite('8.8.8.8', 'd'.repeat(64))],
	])('a forged header changes nothing: %s', async (_case, forged) => {
		const direct = { 'CF-Connecting-IP': VERCEL };
		expect(await remaining(direct)).toBe(9);
		expect(await remaining({ ...forged, ...direct })).toBe(8);
	});

	it('counts two visitors behind one address of Vercel separately', async () => {
		expect(await remaining(throughSite(VISITOR))).toBe(9);
		expect(await remaining(throughSite('203.0.113.8'))).toBe(9);
		expect(await remaining(throughSite(VISITOR))).toBe(8);
		// Visitors of the site do not use up the limit of the address of Vercel
		expect(await remaining({ 'CF-Connecting-IP': VERCEL })).toBe(9);
	});

	it('counts an IPv6 visitor by the network of their home', async () => {
		expect(await remaining(throughSite('2001:db8:1:2::3'))).toBe(9);
		expect(await remaining(throughSite('2001:db8:1:2:ffff::4'))).toBe(8);
		expect(await remaining(throughSite('2001:db8:1:3::3'))).toBe(9);
		// One IPv4 visitor in two spellings
		expect(await remaining(throughSite(`::ffff:${VISITOR}`))).toBe(9);
		expect(await remaining(throughSite(VISITOR))).toBe(8);
	});

	it.each([
		['bookings', 20],
		['accommodations', 10],
	])('refuses the next one of new %s after %i in an hour', async (route, limit) => {
		const user = await createUser(app, 'visitor@test.com');
		const create = () =>
			request(app.getHttpServer())
				.post(`/${route}`)
				.set({ ...throughSite(VISITOR), Authorization: authHeader(app, user, { expiresIn: '1d' }) })
				.send({});
		for (let sent = 0; sent < limit; sent++) {
			// Otherwise the limit of a minute comes first
			if (sent === 10) moveTime(MINUTE_MS);
			await create().expect(400);
		}
		jest.restoreAllMocks();

		moveTime(2 * MINUTE_MS);
		const refused = await create().expect(429);
		const wait = Number(refused.headers['retry-after']);
		expect(wait).toBeGreaterThan(57 * 60);
		expect(wait).toBeLessThanOrEqual(58 * 60);

		jest.restoreAllMocks();
		moveTime(60 * MINUTE_MS);
		await create().expect(400);
	});

	it.each(['text/plain', 'application/x-www-form-urlencoded', undefined])(
		'a page of another site uses up nothing: POST with the type %s',
		async (type) => {
			for (const route of ['/auth/login', '/bookings', '/accommodations', '/payments']) {
				const foreign = request(app.getHttpServer()).post(route);
				if (type) foreign.set('Content-Type', type);
				await foreign.send(type && 'x=1').expect(415);

				const own = await request(app.getHttpServer()).post(route).send({});
				expect(own.headers['x-ratelimit-remaining']).toBe('9');
			}
		},
	);

	it('refuses before anything is read or written', async () => {
		const owner = await createUser(app, 'owner@test.com');
		const { id } = await createAccommodation(app, owner.id);
		const token = authHeader(app, await createUser(app, 'guest@test.com'));
		const body = { accommodationId: id, checkInDate: dayIn(5), checkOutDate: dayIn(7) };
		const book = (sent: object) =>
			request(app.getHttpServer()).post('/bookings').set('Authorization', token).send(sent);
		for (let attempt = 0; attempt < 10; attempt++) await book({}).expect(400);

		await book(body).expect(429);
		expect(await app.get(PrismaService).booking.count()).toBe(0);
	});
});
