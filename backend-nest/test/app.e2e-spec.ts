import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { APP_OPTIONS, configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * E2E tests for Heartland Homes API.
 *
 * These tests use a mocked PrismaService to test the full HTTP pipeline:
 * request → routing → guards → pipes → controller → service → response
 *
 * No real database is required.
 */

const mockAccommodation = {
	id: 1,
	name: 'Test Hotel',
	nameUk: 'Тестовий Готель',
	type: 'HOTEL',
	status: 'PERMITTED',
	city: 'Kyiv',
	location: 'Test St, 1',
	locationUk: 'вул. Тестова, 1',
	latitude: 50.45,
	longitude: 30.52,
	size: '40m²',
	bedrooms: 1,
	dailyRate: 200,
	amenities: ['WiFi'],
	image: null,
	userId: 1,
	createdAt: new Date(),
	updatedAt: new Date(),
	user: { id: 1, firstName: 'Admin', lastName: 'User' },
};

const mockUser = {
	id: 1,
	email: 'test@test.com',
	password: '$2b$10$hashedpassword',
	firstName: 'Test',
	lastName: 'User',
	role: 'CUSTOMER',
	createdAt: new Date(),
	updatedAt: new Date(),
};

const mockPrisma = {
	accommodation: {
		findUnique: jest.fn(),
		findMany: jest.fn().mockResolvedValue([mockAccommodation]),
		count: jest.fn().mockResolvedValue(1),
		create: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
		findFirst: jest.fn(),
	},
	booking: {
		findUnique: jest.fn(),
		findMany: jest.fn().mockResolvedValue([]),
		count: jest.fn().mockResolvedValue(0),
		create: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
		findFirst: jest.fn(),
	},
	user: {
		findUnique: jest.fn(),
		findMany: jest.fn().mockResolvedValue([]),
		create: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
		count: jest.fn().mockResolvedValue(0),
	},
	payment: {
		findUnique: jest.fn(),
		findMany: jest.fn().mockResolvedValue([]),
		count: jest.fn().mockResolvedValue(0),
		create: jest.fn(),
		update: jest.fn(),
	},
	$connect: jest.fn(),
	$disconnect: jest.fn(),
};

describe('Heartland Homes API (e2e)', () => {
	let app: NestExpressApplication;

	beforeAll(async () => {
		const moduleFixture: TestingModule = await Test.createTestingModule({
			imports: [AppModule],
		})
			.overrideProvider(PrismaService)
			.useValue(mockPrisma)
			.compile();

		app = moduleFixture.createNestApplication<NestExpressApplication>(APP_OPTIONS);
		configureApp(app);
		await app.init();
	});

	afterAll(async () => {
		await app.close();
	});

	beforeEach(() => {
		jest.clearAllMocks();
		mockPrisma.accommodation.findMany.mockResolvedValue([mockAccommodation]);
		mockPrisma.accommodation.count.mockResolvedValue(1);
	});

	// ── Public endpoints ──

	describe('GET /accommodations/search', () => {
		it('should return paginated accommodations', async () => {
			const response = await request(app.getHttpServer()).get('/accommodations/search').expect(200);

			expect(response.body).toHaveProperty('content');
			expect(response.body).toHaveProperty('totalPages');
			expect(response.body).toHaveProperty('totalElements');
		});

		it('should filter by city', async () => {
			await request(app.getHttpServer()).get('/accommodations/search?city=Kyiv').expect(200);

			expect(mockPrisma.accommodation.findMany).toHaveBeenCalledWith(
				expect.objectContaining({
					where: expect.objectContaining({
						city: expect.objectContaining({ contains: 'Kyiv' }),
					}),
				}),
			);
		});
	});

	describe('GET /accommodations/:id', () => {
		it('should return accommodation by id', async () => {
			mockPrisma.accommodation.findUnique.mockResolvedValue(mockAccommodation);
			const response = await request(app.getHttpServer()).get('/accommodations/1').expect(200);

			expect(response.body.name).toBe('Test Hotel');
		});

		it('should return 404 for non-existent accommodation', async () => {
			mockPrisma.accommodation.findUnique.mockResolvedValue(null);
			await request(app.getHttpServer()).get('/accommodations/99999').expect(404);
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
			mockPrisma.user.findUnique.mockResolvedValue(mockUser);
			await request(app.getHttpServer())
				.post('/auth/registration')
				.send({
					email: 'test@test.com',
					password: 'password123',
					firstName: 'Test',
					lastName: 'User',
				})
				.expect(409);
		});
	});

	describe('POST /auth/login', () => {
		it('should return 401 for wrong credentials', async () => {
			mockPrisma.user.findUnique.mockResolvedValue(null);
			await request(app.getHttpServer())
				.post('/auth/login')
				.send({ email: 'wrong@test.com', password: 'wrong' })
				.expect(401);
		});

		it('should return 400 or 401 for missing fields', async () => {
			const response = await request(app.getHttpServer()).post('/auth/login').send({});

			expect([400, 401]).toContain(response.status);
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

		it('GET /accommodations/invalid-id should return 400', async () => {
			await request(app.getHttpServer()).get('/accommodations/abc').expect(400);
		});
	});
});
