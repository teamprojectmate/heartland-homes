import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';
import { describeApi } from '../src/api-docs';
import { PrismaService } from '../src/prisma/prisma.service';
import { UsersService } from '../src/users/users.service';
import { createStripeSession, refusedByStripe } from './fake-stripe';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	dayIn,
	startTestApp,
} from './test-app';

type Schema = { properties: Record<string, object>; required?: string[] };

describe('The start of the API', () => {
	it.each([
		['JWT_SECRET', 'short'],
		['STRIPE_WEBHOOK_SECRET', ''],
		['VISITOR_PROXY_SECRET', 'short'],
		['FRONTEND_URL', 'site.com'],
	])('does not start with a wrong %s', async (name, value) => {
		const before = process.env[name];
		process.env[name] = value;
		try {
			await expect(
				jest.isolateModulesAsync(async () => {
					const { Test } = await import('@nestjs/testing');
					const { AppModule } = await import('../src/app.module');
					await Test.createTestingModule({ imports: [AppModule] }).compile();
				}),
			).rejects.toThrow(name);
		} finally {
			if (before === undefined) delete process.env[name];
			else process.env[name] = before;
		}
	});
});

describe('A started API', () => {
	let app: NestExpressApplication;

	beforeAll(async () => {
		app = await startTestApp();
		await clearDatabase(app);
	});
	afterAll(() => app.close());
	afterEach(() => jest.restoreAllMocks());

	describe('Swagger', () => {
		let api: OpenAPIObject;
		const schema = (name: string) => api.components?.schemas?.[name] as Schema;

		beforeAll(() => {
			api = describeApi(app);
		});

		it('describes the fields of every body', () => {
			const schemas = Object.entries(api.components?.schemas ?? {}) as [string, Schema][];
			expect(schemas.length).toBeGreaterThan(0);
			const withoutFields = schemas.filter(([, { properties }]) => !Object.keys(properties).length);
			expect(withoutFields).toEqual([]);
		});

		it('describes a listing with its coordinates', () => {
			const { properties, required } = schema('CreateAccommodationDto');
			expect(Object.keys(properties)).toHaveLength(17);
			expect(properties).toMatchObject({
				latitude: { type: 'number', minimum: -90, maximum: 90, nullable: true },
				longitude: { type: 'number', minimum: -180, maximum: 180, nullable: true },
			});
			expect(required?.sort()).toEqual(['amenities', 'city', 'dailyRate', 'name', 'type']);
			expect(schema('UpdateAccommodationDto').required).toBeUndefined();
		});

		it('lets a list be asked without a page', () => {
			const parameters = api.paths['/users']?.get?.parameters;
			expect(parameters).toEqual([
				expect.objectContaining({ name: 'page', required: false }),
				expect.objectContaining({ name: 'size', required: false }),
				expect.objectContaining({ name: 'sort', required: false }),
			]);
		});

		it('lets listings be searched without dates and guests', () => {
			const parameters = api.paths['/accommodations/search']?.get?.parameters;
			for (const name of ['checkIn', 'checkOut', 'guests', 'bedrooms', 'amenities']) {
				expect(parameters).toContainEqual(expect.objectContaining({ name, required: false }));
			}
			expect(parameters).toContainEqual(
				expect.objectContaining({
					name: 'amenities',
					schema: expect.objectContaining({ type: 'string', maxLength: 509 }),
				}),
			);
		});

		it('describes a day as a date without time', () => {
			const day = { type: 'string', format: 'date' };
			const days = { checkInDate: day, checkOutDate: day };
			expect(schema('CreateBookingDto').properties).toMatchObject(days);
			expect(schema('CreateBookingDto').properties).toHaveProperty('guests');
			expect(schema('CreateBookingDto').required).toHaveLength(3);
			expect(schema('UpdateBookingDto').properties).toMatchObject(days);
			expect(schema('UpdateBookingDto').required).toBeUndefined();
		});
	});

	describe('The log', () => {
		const PRIVATE = 'private-value';

		/** All that is printed while the profile of a person fails with this error. */
		const printed = async (fail: () => Promise<unknown>, status: number): Promise<string> => {
			const lines: unknown[] = [];
			const keep = (...args: unknown[]) => {
				lines.push(...args);
			};
			for (const level of ['error', 'warn', 'log', 'info'] as const) {
				jest.spyOn(console, level).mockImplementation(keep);
			}
			jest.spyOn(Logger.prototype, 'error').mockImplementation(keep);
			jest.spyOn(Logger.prototype, 'warn').mockImplementation(keep);
			jest.spyOn(app.get(UsersService), 'findMe').mockImplementation(fail as never);
			const guest = await createUser(app, `${status}-${Date.now()}@test.com`);

			await request(app.getHttpServer())
				.get('/users/me')
				.set('Authorization', authHeader(app, guest))
				.expect(status);
			return lines.join('\n');
		};

		it('of a wrong query names the place, not the values', async () => {
			const prisma = app.get(PrismaService);
			const text = await printed(
				() => prisma.user.create({ data: { email: PRIVATE, password: 5 } as never }),
				500,
			);
			expect(text).toContain('PrismaClientValidationError');
			expect(text).toMatch(/at .+:\d+:\d+/);
			expect(text).not.toContain(PRIVATE);
		});

		it('of a value that the database refused names the codes', async () => {
			const prisma = app.get(PrismaService);
			const text = await printed(() => prisma.$queryRaw`SELECT ${PRIVATE}::int`, 500);
			expect(text).toContain('P2010 22P02');
			expect(text).not.toContain(PRIVATE);
		});

		it('of a refusal of the database names the rule', async () => {
			const prisma = app.get(PrismaService);
			const twice = { email: PRIVATE, password: 'x', firstName: 'A', lastName: 'B' };
			await prisma.user.create({ data: twice });
			const text = await printed(() => prisma.user.create({ data: twice }), 409);
			expect(text).toContain('P2002 23505 users_email_key User');
			expect(text).not.toContain(PRIVATE);
		});

		it('of a refusal of Stripe names its codes, not the email', async () => {
			const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
			const guest = await createUser(app, 'paying@test.com');
			const { id } = await createAccommodation(app, guest.id);
			const { id: bookingId } = await app.get(PrismaService).booking.create({
				data: {
					accommodationId: id,
					userId: guest.id,
					checkInDate: new Date(dayIn(5)),
					checkOutDate: new Date(dayIn(7)),
					totalPrice: 400,
				},
			});
			createStripeSession.mockRejectedValueOnce(
				refusedByStripe(`Invalid email address: ${guest.email}`, 'email_invalid'),
			);

			await request(app.getHttpServer())
				.post('/payments')
				.set('Authorization', authHeader(app, guest))
				.send({ bookingId })
				.expect(502);
			expect(log.mock.calls).toEqual([
				[expect.any(String), 'StripeInvalidRequestError email_invalid 400'],
			]);
		});
	});
});
