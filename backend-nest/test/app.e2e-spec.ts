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

const REGISTRATION = {
	email: 'test@test.com',
	password: 'password123',
	firstName: 'Test',
	lastName: 'User',
};

describe('Heartland Homes API (e2e)', () => {
	let app: NestExpressApplication;
	let manager: User;

	beforeAll(async () => {
		app = await startTestApp();
	});

	afterAll(async () => {
		await app.close();
	});

	beforeEach(async () => {
		await clearDatabase(app);
		manager = await createUser(app, 'manager@test.com', 'MANAGER');
	});

	// ── Health ──

	it('GET /health should name the running commit and never be cached', async () => {
		const response = await request(app.getHttpServer()).get('/health').expect(200);

		expect(response.body).toEqual({ status: 'ok', commit: 'test-commit' });
		expect(response.headers['cache-control']).toBe('no-store');
	});

	it('should answer the last requests before it leaves the database', async () => {
		const stoppingApp = await startTestApp();
		const order: string[] = [];
		stoppingApp.getHttpServer().on('close', () => order.push('server'));
		const prisma = stoppingApp.get(PrismaService);
		const disconnect = prisma.$disconnect.bind(prisma);
		jest.spyOn(prisma, '$disconnect').mockImplementation(async () => {
			order.push('database');
			await disconnect();
		});

		await stoppingApp.close();

		expect(order).toEqual(['server', 'database']);
	});

	// ── Public endpoints ──

	describe('GET /accommodations/search', () => {
		it('should return paginated accommodations', async () => {
			await createAccommodation(app, manager.id);
			const response = await request(app.getHttpServer()).get('/accommodations/search').expect(200);

			expect(response.body).toMatchObject({
				content: [{ name: 'Test Hotel' }],
				totalPages: 1,
				totalElements: 1,
			});
		});

		it('should filter by city', async () => {
			await createAccommodation(app, manager.id, { city: 'Kyiv' });
			await createAccommodation(app, manager.id, { city: 'Lviv' });
			const response = await request(app.getHttpServer())
				.get('/accommodations/search?city=Lviv')
				.expect(200);

			expect(response.body).toMatchObject({ content: [{ city: 'Lviv' }], totalElements: 1 });
		});
	});

	describe('GET /accommodations/:id', () => {
		it('should return accommodation by id', async () => {
			const { id } = await createAccommodation(app, manager.id);
			const response = await request(app.getHttpServer()).get(`/accommodations/${id}`).expect(200);

			expect(response.body.name).toBe('Test Hotel');
		});

		it('should return 404 for non-existent accommodation', async () => {
			await request(app.getHttpServer()).get('/accommodations/99999999').expect(404);
		});
	});

	// ── Auth endpoints ──

	describe('POST /auth/registration', () => {
		it('should return 400 for invalid body', async () => {
			await request(app.getHttpServer())
				.post('/auth/registration')
				.send({ email: 'invalid' })
				.expect(400);
		});

		it('should return 409 for duplicate email', async () => {
			const register = () =>
				request(app.getHttpServer()).post('/auth/registration').send(REGISTRATION);

			await register().expect(201);
			await register().expect(409);
		});
	});

	describe('POST /auth/login', () => {
		it('should return 401 for wrong credentials', async () => {
			const login = (email: string, password: string) =>
				request(app.getHttpServer()).post('/auth/login').send({ email, password });
			await request(app.getHttpServer()).post('/auth/registration').send(REGISTRATION).expect(201);

			await login(REGISTRATION.email, REGISTRATION.password).expect(201);
			await login(REGISTRATION.email, 'wrong').expect(401);
			await login('wrong@test.com', REGISTRATION.password).expect(401);
		});

		it('should return 400 for missing fields', async () => {
			await request(app.getHttpServer()).post('/auth/login').send({}).expect(400);
		});
	});

	// ── Protected endpoints (no auth) ──

	describe('Protected endpoints without token', () => {
		it('GET /bookings should return 401', async () => {
			await request(app.getHttpServer()).get('/bookings').expect(401);
		});

		it('POST /bookings should return 401', async () => {
			await request(app.getHttpServer())
				.post('/bookings')
				.send({ accommodationId: 1, checkInDate: '2026-06-01', checkOutDate: '2026-06-05' })
				.expect(401);
		});

		it('GET /bookings/my should return 401', async () => {
			await request(app.getHttpServer()).get('/bookings/my').expect(401);
		});

		it('GET /users/me should return 401', async () => {
			await request(app.getHttpServer()).get('/users/me').expect(401);
		});
	});

	// ── Settings shared with production ──

	describe('App settings', () => {
		it.each([
			['http://localhost:5173', 'http://localhost:5173'],
			['https://other-site.example', undefined],
		])('should answer the origin %s with the allowed origin %s', async (origin, allowed) => {
			const response = await request(app.getHttpServer())
				.get('/accommodations/search')
				.set('Origin', origin);

			expect(response.headers['access-control-allow-origin']).toBe(allowed);
			// No page of another address may send the cookie of the session
			expect(response.headers['access-control-allow-credentials']).toBeUndefined();
		});

		it('should send security headers', async () => {
			const response = await request(app.getHttpServer()).get('/accommodations/search');

			expect(response.headers['x-content-type-options']).toBe('nosniff');
		});

		it('should count sign-in attempts by the address that the proxy reports', async () => {
			const remainingAttempts = async (address: string) => {
				const response = await request(app.getHttpServer())
					.post('/auth/login')
					.set('X-Forwarded-For', address)
					.send({});
				return Number(response.headers['x-ratelimit-remaining']);
			};

			const first = await remainingAttempts('203.0.113.1');

			expect(first).toBeGreaterThan(0);
			// A visitor can forge every address except the last one, which the proxy adds itself
			expect(await remainingAttempts('198.51.100.7, 203.0.113.1')).toBe(first - 1);
			expect(await remainingAttempts('203.0.113.2')).toBe(first);
		});
	});

	// ── Validation ──

	describe('Input validation', () => {
		it('POST /auth/registration should reject short password', async () => {
			const response = await request(app.getHttpServer())
				.post('/auth/registration')
				.send({
					email: 'new@test.com',
					password: '12',
					firstName: 'A',
					lastName: 'B',
				})
				.expect(400);

			expect(response.body.message).toBeDefined();
		});

		it('should reject an unknown field in the error format of the API', async () => {
			const response = await request(app.getHttpServer())
				.post('/auth/registration')
				.send({
					email: 'new@test.com',
					password: 'password123',
					firstName: 'Test',
					lastName: 'User',
					role: 'MANAGER',
				})
				.expect(400);

			expect(response.body).toEqual({
				statusCode: 400,
				message: ['property role should not exist'],
				timestamp: expect.any(String),
			});
		});

		describe('picture address of an accommodation', () => {
			const send = (method: 'post' | 'put', path: string, body: object) =>
				request(app.getHttpServer())
					[method](path)
					.set('Authorization', authHeader(app, manager))
					.send(body);
			const create = (image?: unknown) =>
				send('post', '/accommodations', {
					name: 'House',
					type: 'HOUSE',
					city: 'Kyiv',
					dailyRate: 100,
					amenities: ['WiFi'],
					image,
				});

			it.each([
				'http://example.com/a.jpg',
				'example.com/a.jpg',
				'https://',
				'https://example.com/a b.jpg',
				'javascript:alert(1)//https://example.com',
				42,
			])('should reject %s', async (image) => {
				await create(image).expect(400);
				const { id } = await createAccommodation(app, manager.id);
				await send('put', `/accommodations/${id}`, { image }).expect(400);
			});

			it.each([
				[undefined, null],
				['', ''],
				[' https://example.com/a.jpg?w=800 ', 'https://example.com/a.jpg?w=800'],
			])('should accept %j', async (image, saved) => {
				const response = await create(image).expect(201);

				expect(response.body.image).toBe(saved);
			});

			it('should keep an old address when another field changes, and let it be removed', async () => {
				const image = 'http://example.com/old.jpg';
				const { id } = await createAccommodation(app, manager.id, { image });
				const path = `/accommodations/${id}`;

				const renamed = await send('put', path, { name: 'New name' }).expect(200);
				expect(renamed.body).toMatchObject({ name: 'New name', image });

				const cleared = await send('put', path, { image: '' }).expect(200);
				expect(cleared.body.image).toBe('');
			});
		});

		it('GET /accommodations/invalid-id should return 400', async () => {
			await request(app.getHttpServer()).get('/accommodations/abc').expect(400);
		});
	});
});
