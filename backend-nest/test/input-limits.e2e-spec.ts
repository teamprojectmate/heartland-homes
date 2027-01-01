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

const TOO_BIG_ID = 2_147_483_648;
const ZERO_BYTE = '\u0000';
const LISTING = {
	name: 'House',
	type: 'HOUSE',
	city: 'Kyiv',
	dailyRate: 100,
	amenities: ['WiFi'],
};
/** The parser takes 100 KB: 102 400 bytes. */
const bodyOf = (bytes: number) => {
	const empty = JSON.stringify({ email: '' }).length;
	return JSON.stringify({ email: 'x'.repeat(bytes - empty) });
};

describe('Bad input is refused, never a fault of the server (e2e)', () => {
	let app: NestExpressApplication;
	let prisma: PrismaService;
	let manager: User;
	let guest: User;

	beforeAll(async () => {
		app = await startTestApp();
		prisma = app.get(PrismaService);
	});

	afterAll(async () => {
		await app.close();
	});

	beforeEach(async () => {
		await clearDatabase(app);
		manager = await createUser(app, 'manager@test.com', 'MANAGER');
		guest = await createUser(app, 'guest@test.com');
	});

	const send = (
		method: 'get' | 'post' | 'put' | 'patch' | 'delete',
		path: string,
		body?: object,
		user = manager,
	) =>
		request(app.getHttpServer())
			[method](path)
			.set('Authorization', authHeader(app, user))
			.send(body);

	describe('an id that does not fit the database', () => {
		it.each<[Parameters<typeof send>[0], string, object | undefined]>([
			['get', '/accommodations/:id', undefined],
			['get', '/accommodations/:id/booked-dates', undefined],
			['put', '/accommodations/:id', {}],
			['patch', '/accommodations/:id/status', { status: 'PERMITTED', updatedAt: dayIn(0) }],
			['delete', '/accommodations/:id', undefined],
			['get', '/bookings/:id', undefined],
			['put', '/bookings/:id', {}],
			['delete', '/bookings/:id', undefined],
			['put', '/users/:id/role', { role: 'CUSTOMER' }],
			['delete', '/users/:id', undefined],
			['get', '/bookings?userId=:id', undefined],
			['get', '/payments?userId=:id', undefined],
			['post', '/payments', { bookingId: TOO_BIG_ID }],
			['post', '/payments/check', { bookingId: TOO_BIG_ID }],
			[
				'post',
				'/bookings',
				{ accommodationId: TOO_BIG_ID, checkInDate: dayIn(1), checkOutDate: dayIn(2) },
			],
		])('%s %s', async (method, path, body) => {
			await send(method, path.replace(':id', `${TOO_BIG_ID}`), body).expect(400);
		});
	});

	it.each([
		'/accommodations',
		'/accommodations/search',
		'/accommodations/me',
		'/bookings',
		'/bookings/my',
		'/payments',
		'/users',
	])(
		'%s: an unknown word in the address is refused, also the name of our own code',
		async (path) => {
			await send('get', `${path}?skip=1`).expect(400);
			await send('get', `${path}?page=1&size=1`).expect(200);
		},
	);

	it('a body with thousands of levels is refused', async () => {
		const LEVELS = 45_000;
		await request(app.getHttpServer())
			.post('/auth/login')
			.type('json')
			.send(`{"email":${'['.repeat(LEVELS)}${']'.repeat(LEVELS)}}`)
			.expect(400);
	});

	it.each(['/auth/login', '/payments/webhook'])(
		'%s: a content type without a name is refused',
		async (path) => {
			await request(app.getHttpServer())
				.post(path)
				.set('Content-Type', ';;;')
				.send('{}')
				.expect(415);
		},
	);

	describe('a listing', () => {
		it.each([[['']], [[' ']], [['WiFi', '']], ['WiFi']])(
			'amenities %j are refused',
			async (amenities) => {
				const { id } = await createAccommodation(app, manager.id);
				await send('put', `/accommodations/${id}`, { amenities }).expect(400);
			},
		);

		it('amenities are saved without spaces around them', async () => {
			const { id } = await createAccommodation(app, manager.id);
			const { body } = await send('put', `/accommodations/${id}`, {
				amenities: [' WiFi '],
			}).expect(200);
			expect(body.amenities).toEqual(['WiFi']);
		});

		it('is saved at the limits', async () => {
			const atLimit = {
				...LISTING,
				name: '😀'.repeat(120),
				city: 'ж'.repeat(100),
				location: 'ж'.repeat(200),
				size: 'ж'.repeat(20),
				bedrooms: 50,
				maxGuests: 50,
				latitude: -90,
				longitude: 180,
				amenities: Array.from({ length: 30 }, () => 'ж'.repeat(50)),
				image: 'https://a.b/'.padEnd(2048, 'c'),
			};
			const { body } = await send('post', '/accommodations', atLimit).expect(201);
			expect(body).toMatchObject(atLimit);
		});

		it('keeps zero coordinates and refuses a number with letters', async () => {
			const { body } = await send('post', '/accommodations', {
				...LISTING,
				latitude: '0',
				longitude: 0,
			}).expect(201);
			expect(body).toMatchObject({ latitude: 0, longitude: 0 });

			await send('put', `/accommodations/${body.id}`, { latitude: '12abc' }).expect(400);
		});

		it('null clears only what may be empty', async () => {
			const optional = {
				nameUk: 'Дім',
				location: 'Street',
				locationUk: 'Вулиця',
				latitude: 50,
				longitude: 30,
				size: '40',
				bedrooms: 2,
				maxGuests: 4,
				image: 'https://example.com/a.jpg',
			};
			const { id } = await createAccommodation(app, manager.id, optional);
			const path = `/accommodations/${id}`;

			for (const field of ['name', 'type', 'city', 'dailyRate', 'amenities']) {
				await send('put', path, { [field]: null }).expect(400);
			}
			await send('put', path, { name: 'New name' }).expect(200);
			expect(await prisma.accommodation.findUnique({ where: { id } })).toMatchObject(optional);

			const cleared = Object.fromEntries(Object.keys(optional).map((field) => [field, null]));
			const { body } = await send('put', path, cleared).expect(200);
			expect(body).toMatchObject({ name: 'New name', ...cleared });
		});
	});

	it('null in a profile or a booking is refused', async () => {
		const { id: accommodationId } = await createAccommodation(app, manager.id);
		const { body: booking } = await send(
			'post',
			'/bookings',
			{ accommodationId, checkInDate: dayIn(10), checkOutDate: dayIn(12) },
			guest,
		).expect(201);

		await send('put', '/users/me', { firstName: null }, guest).expect(400);
		for (const field of ['accommodationId', 'checkInDate', 'checkOutDate', 'status']) {
			await send('put', `/bookings/${booking.id}`, { [field]: null }).expect(400);
		}
	});

	describe('a zero byte in a text', () => {
		it('is refused in a search and in a saved row', async () => {
			await send('get', '/accommodations/search?city=%00').expect(400);
			const { body } = await send('post', '/accommodations', {
				...LISTING,
				name: `House${ZERO_BYTE}`,
			}).expect(400);
			expect(body.message).toBe('Text cannot contain a zero byte');
			await send('post', '/accommodations', { ...LISTING, amenities: [ZERO_BYTE] }).expect(400);
			await send('put', '/users/me', { lastName: `A${ZERO_BYTE}` }).expect(400);
		});
	});

	describe('a search', () => {
		it.each([
			['%25', ['100% Town']],
			['_', ['Old_Town']],
			['%5C', ['Back\\Town']],
			['town', ['100% Town', 'Back\\Town', 'Old_Town', 'Town']],
		])('city=%s finds %j', async (city, expected) => {
			for (const name of ['100% Town', 'Old_Town', 'Back\\Town', 'Town']) {
				await createAccommodation(app, manager.id, { city: name });
			}
			const { body } = await send('get', `/accommodations/search?city=${city}`).expect(200);
			expect(body.content.map((item: { city: string }) => item.city).sort()).toEqual(expected);
		});

		it.each(['page=10001', 'size=101', `sort=${'a'.repeat(51)}`, `city=${'a'.repeat(101)}`])(
			'refuses %s',
			async (query) => {
				await send('get', `/accommodations/search?${query}`).expect(400);
			},
		);

		it('takes the last page and a price beyond every listing', async () => {
			await createAccommodation(app, manager.id);
			for (const query of ['page=10000&size=100', 'minDailyRate=1e300']) {
				const { body } = await send('get', `/accommodations/search?${query}`).expect(200);
				expect(body.content).toEqual([]);
			}
		});
	});

	describe('a body', () => {
		const signIn = (body: string | Buffer, headers: Record<string, string> = {}) =>
			request(app.getHttpServer())
				.post('/auth/login')
				.set({ 'Content-Type': 'application/json', ...headers })
				.send(body);

		it('of 100 KB is read, one byte more is 413', async () => {
			await signIn(bodyOf(102_400)).expect(400);
			const { body } = await signIn(bodyOf(102_401)).expect(413);
			expect(body).toEqual({
				statusCode: 413,
				message: 'request entity too large',
				timestamp: expect.any(String),
			});
		});

		it('that cannot be read keeps the reason of the parser', async () => {
			await signIn('{"email":').expect(400);
			await signIn('{}', { 'Content-Encoding': 'unknown' }).expect(415);
			await signIn('{}', { 'Content-Encoding': 'gzip' }).expect(400);
			await signIn('{}', { 'Content-Type': 'application/json; charset=koi8-r' }).expect(415);
		});
	});

	it('half of an emoji is refused in an email and a password, and replaced in a name', async () => {
		const half = '\\ud83d';
		const post = (path: string, body: string) =>
			request(app.getHttpServer())
				.post(path)
				.set({ 'Content-Type': 'application/json', Authorization: authHeader(app, manager) })
				.send(body);
		const person = '"email":"a@test.com","firstName":"A","lastName":"B"';

		await post('/auth/login', `{"email":"${half}@test.com","password":"x"}`).expect(400);
		await post('/auth/registration', `{${person},"password":"${half}abcdefgh"}`).expect(400);
		const { body } = await post(
			'/accommodations',
			JSON.stringify(LISTING).replace('House', `House${half}`),
		).expect(201);
		expect((await prisma.accommodation.findUnique({ where: { id: body.id } }))?.name).toBe(
			'House\ufffd',
		);
	});

	it.each(['post', 'put'] as const)(
		'%s: half of an emoji in amenities is replaced',
		async (method) => {
			const { id } = await createAccommodation(app, manager.id);
			const path = method === 'post' ? '/accommodations' : `/accommodations/${id}`;
			const { body } = await send(method, path, {
				...LISTING,
				amenities: ['\ud83d', 'Wi\ude00Fi\ud83d', '😀'],
			}).expect(method === 'post' ? 201 : 200);

			const saved = await prisma.accommodation.findUnique({ where: { id: body.id } });
			expect(saved?.amenities).toEqual(['\ufffd', 'Wi\ufffdFi\ufffd', '😀']);
		},
	);

	it('a payment takes only the booking', async () => {
		await send('post', '/payments', { bookingId: 1 }).expect(404);
		await send('post', '/payments', { bookingId: 1, paymentType: 'PAYMENT' }).expect(400);
	});
});

describe('The list of users (e2e)', () => {
	let app: NestExpressApplication;
	let manager: User;
	let guest: User;
	let ids: number[];

	beforeAll(async () => {
		app = await startTestApp();
		await clearDatabase(app);
		const prisma = app.get(PrismaService);
		manager = await createUser(app, 'manager@test.com', 'MANAGER');
		for (let index = 0; index < 11; index++) {
			guest = await createUser(app, `guest${index}@test.com`);
		}
		// Registered at one moment: only the id keeps their order
		await prisma.user.updateMany({ data: { createdAt: new Date('2026-01-01') } });
		await prisma.user.update({
			where: { id: manager.id },
			data: { createdAt: new Date('2026-02-01') },
		});
		const users = await prisma.user.findMany({ where: { role: 'CUSTOMER' } });
		ids = [manager.id, ...users.map(({ id }) => id).sort((a, b) => b - a)];
	});

	afterAll(async () => {
		await app.close();
	});

	const list = async (query = '') => {
		const { body } = await request(app.getHttpServer())
			.get(`/users${query}`)
			.set('Authorization', authHeader(app, manager))
			.expect(200);
		return { ...body, content: body.content.map(({ id }: User) => id) };
	};

	it('is only for managers', async () => {
		const server = app.getHttpServer();
		await request(server).get('/users').expect(401);
		await request(server).get('/users').set('Authorization', authHeader(app, guest)).expect(403);
	});

	it('comes in pages, the newest first', async () => {
		const page = { size: 5, totalElements: 12, totalPages: 3 };
		expect(await list('?size=5')).toEqual({ ...page, page: 0, content: ids.slice(0, 5) });
		expect(await list('?size=5&page=1')).toEqual({ ...page, page: 1, content: ids.slice(5, 10) });
		expect(await list('?size=5&page=2')).toEqual({ ...page, page: 2, content: ids.slice(10) });
		expect(await list('?size=5&page=3')).toEqual({ ...page, page: 3, content: [] });
	});

	it('has 10 on a page when nothing is asked', async () => {
		expect((await list()).content).toEqual(ids.slice(0, 10));
	});
});
