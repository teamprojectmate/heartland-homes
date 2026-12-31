import type { NestExpressApplication } from '@nestjs/platform-express';
import type { User } from '@prisma/client';
import request from 'supertest';
import { BOOKING_MESSAGES } from '../src/bookings/booking-rules';
import { PrismaService } from '../src/prisma/prisma.service';
import { resetStripe } from './fake-stripe';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	dayIn,
	inOrder,
	startTestApp,
} from './test-app';

describe('Guests in a booking (e2e)', () => {
	let app: NestExpressApplication;
	let prisma: PrismaService;
	let owner: User;
	let guest: User;
	let manager: User;

	beforeAll(async () => {
		app = await startTestApp();
		prisma = app.get(PrismaService);
	});

	afterAll(async () => {
		await app.close();
	});

	beforeEach(async () => {
		resetStripe();
		await clearDatabase(app);
		owner = await createUser(app, 'owner@test.com');
		guest = await createUser(app, 'guest@test.com');
		manager = await createUser(app, 'manager@test.com', 'MANAGER');
	});

	const send = (who: User, method: 'get' | 'post' | 'put', path: string, body?: object) =>
		request(app.getHttpServer())
			[method](path)
			.set('Authorization', authHeader(app, who))
			.send(body);
	const book = (accommodationId: number, guests?: unknown) =>
		send(guest, 'post', '/bookings', {
			accommodationId,
			checkInDate: dayIn(10),
			checkOutDate: dayIn(12),
			guests,
		});
	const listingFor = async (maxGuests: number | null) =>
		(await createAccommodation(app, owner.id, { maxGuests })).id;
	// By the manager: after a change of the owner the listing waits for approval and cannot be booked
	const lower = (id: number, maxGuests: number) =>
		send(manager, 'put', `/accommodations/${id}`, { maxGuests });

	it('as many as the listing takes, one more is refused and nothing is saved', async () => {
		const id = await listingFor(4);

		const refused = await book(id, 5).expect(400);
		expect(refused.body.message).toBe(BOOKING_MESSAGES.tooManyGuests);
		expect(await prisma.booking.count()).toBe(0);

		const { body } = await book(id, 4).expect(201);
		expect(body.guests).toBe(4);
	});

	it('the price does not depend on the guests', async () => {
		const { body } = await book(await listingFor(4), 3).expect(201);
		expect(body.totalPrice).toBe(400);
	});

	it('a listing without a number takes up to 50', async () => {
		const id = await listingFor(null);
		await book(id, 51).expect(400);
		expect((await book(id, 50).expect(201)).body.guests).toBe(50);
	});

	it('a page that does not know the field books as before', async () => {
		const { body } = await book(await listingFor(1)).expect(201);
		expect(body.guests).toBeNull();
	});

	it.each([0, -1, 1.5, '2', 'abc', '', null, [2], [1, 2], { a: 1 }, true])(
		'%j is refused',
		async (guests) => {
			await book(await listingFor(4), guests).expect(400);
			expect(await prisma.booking.count()).toBe(0);
		},
	);

	it('the guest, in the list and on the page, and the manager see the number', async () => {
		const { body } = await book(await listingFor(4), 3).expect(201);
		const path = `/bookings/${body.id}`;

		for (const [who, list] of [
			[guest, '/bookings/my'],
			[manager, '/bookings'],
		] as const) {
			expect((await send(who, 'get', path).expect(200)).body.guests).toBe(3);
			expect((await send(who, 'get', list).expect(200)).body.content).toMatchObject([
				{ guests: 3 },
			]);
		}
	});

	it('the days that the calendar shows to everybody have no number of guests', async () => {
		const id = await listingFor(4);
		await book(id, 3).expect(201);
		const { body } = await request(app.getHttpServer())
			.get(`/accommodations/${id}/booked-dates`)
			.expect(200);
		expect(Object.keys(body[0]).sort()).toEqual(['checkInDate', 'checkOutDate']);
	});

	it('the number stays when the dates are moved, and cannot be changed', async () => {
		const id = await listingFor(4);
		const { body } = await book(id, 4).expect(201);
		const path = `/bookings/${body.id}`;
		await lower(id, 2).expect(200);

		await send(guest, 'put', path, { guests: 1 }).expect(400);
		const moved = await send(guest, 'put', path, { checkOutDate: dayIn(13) }).expect(200);
		expect(moved.body.guests).toBe(4);
	});

	it('refused after the number was lowered', async () => {
		const id = await listingFor(4);
		await lower(id, 2).expect(200);
		const { body } = await book(id, 3).expect(400);
		expect(body.message).toBe(BOOKING_MESSAGES.tooManyGuests);
	});

	it('refused also when it is lowered at the same moment', async () => {
		const id = await listingFor(4);
		let refusal = '';
		const answers = await inOrder(prisma, 'accommodations', id, [
			() => lower(id, 2),
			() =>
				book(id, 3).expect(({ body }) => {
					refusal = body.message;
				}),
		]);
		expect(answers).toEqual([200, 400]);
		expect(refusal).toBe(BOOKING_MESSAGES.tooManyGuests);
	});
});
