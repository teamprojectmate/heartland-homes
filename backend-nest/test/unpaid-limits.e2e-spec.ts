import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Prisma, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createStripeSession, resetStripe, saveStripePage } from './fake-stripe';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	dayIn,
	startTestApp,
} from './test-app';

const MINUTE = 60_000;
const TOO_MANY = 'You already have 3 unpaid bookings, pay for one or cancel it first';
const TIME_OVER = 'The time to pay for this booking is over';

let app: NestExpressApplication;
let prisma: PrismaService;
let guest: User;
let listingId: number;
let nextDay: number;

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
	guest = await createUser(app, 'guest@test.com');
	listingId = (await createAccommodation(app, guest.id)).id;
	nextDay = 10;
});

const inMinutes = (minutes: number): Date => new Date(Date.now() + minutes * MINUTE);
const saveBooking = async (
	booking: Partial<Prisma.BookingUncheckedCreateInput> = {},
	payment?: Partial<Prisma.PaymentUncheckedCreateInput>,
): Promise<number> => {
	const from = nextDay++;
	const { id } = await prisma.booking.create({
		data: {
			accommodationId: listingId,
			userId: guest.id,
			checkInDate: new Date(dayIn(from)),
			checkOutDate: new Date(dayIn(from + 1)),
			totalPrice: 400,
			...(payment && { payment: { create: { amount: 400, ...payment } } }),
			...booking,
		},
	});
	return id;
};
const send = (method: 'get' | 'post', path: string, body?: object, who = guest) =>
	request(app.getHttpServer())[method](path).set('Authorization', authHeader(app, who)).send(body);
const pay = (bookingId: number) => send('post', '/payments', { bookingId });
const book = (accommodationId = listingId, who = guest) =>
	send(
		'post',
		'/bookings',
		{ accommodationId, checkInDate: dayIn(40), checkOutDate: dayIn(42) },
		who,
	);
const statusOf = async (id: number) =>
	(await prisma.booking.findUniqueOrThrow({ where: { id } })).status;

describe('At most 3 unpaid bookings (e2e)', () => {
	it.each<[string, Partial<Prisma.PaymentUncheckedCreateInput> | undefined]>([
		['without a payment', undefined],
		['with a payment that waits', {}],
		['with a failed payment', { status: 'FAILED' }],
	])('the 4th one, %s: 409', async (_name, payment) => {
		for (let index = 0; index < 2; index++) await saveBooking({}, payment);
		await book().expect(201);

		const other = (await createAccommodation(app, guest.id)).id;
		const { body } = await book(other).expect(409);

		expect(body.message).toBe(TOO_MANY);
		expect(await prisma.booking.count()).toBe(3);
	});

	it.each<[string, Partial<Prisma.BookingUncheckedCreateInput>, object | undefined]>([
		['confirmed', { status: 'CONFIRMED' }, undefined],
		['canceled', { status: 'CANCELED' }, undefined],
		['paid', {}, { status: 'PAID' }],
		['practice', { isPractice: true }, undefined],
		['too old', { createdAt: inMinutes(-31) }, undefined],
	])('%s ones are not counted', async (_name, booking, payment) => {
		for (let index = 0; index < 3; index++) await saveBooking(booking, payment);
		const other = (await createAccommodation(app, guest.id)).id;
		await book(other).expect(201);
	});

	it('the bookings of another guest are not counted', async () => {
		for (let index = 0; index < 3; index++) await saveBooking();
		await book(listingId, await createUser(app, 'other@test.com')).expect(201);
	});

	it('a demo account has no limit: everybody books through it', async () => {
		await prisma.user.update({ where: { id: guest.id }, data: { isDemo: true } });
		for (let index = 0; index < 3; index++) await saveBooking();
		await book().expect(201);
	});

	it('5 at once for different listings, with 1 unpaid already: 2 pass', async () => {
		await saveBooking();
		const listings = await Promise.all(
			Array.from({ length: 5 }, () => createAccommodation(app, guest.id)),
		);

		const answers = await Promise.all(listings.map(({ id }) => book(id)));

		expect(answers.map(({ status }) => status).sort()).toEqual([201, 201, 409, 409, 409]);
	});

	it('5 guests at once for days that have just become free: one gets them', async () => {
		await saveBooking({
			createdAt: inMinutes(-31),
			checkInDate: new Date(dayIn(40)),
			checkOutDate: new Date(dayIn(42)),
		});
		const guests = await Promise.all(
			Array.from({ length: 5 }, (_, index) => createUser(app, `guest${index}@test.com`)),
		);

		const answers = await Promise.all(guests.map((who) => book(listingId, who)));

		expect(answers.map(({ status }) => status).sort()).toEqual([201, 409, 409, 409, 409]);
	});
});

describe('Time to pay (e2e)', () => {
	it.each<[string, number, Partial<Prisma.BookingUncheckedCreateInput>, number]>([
		['29 minutes', 29, {}, 201],
		['31 minutes', 31, {}, 409],
		['31 minutes, confirmed by a manager', 31, { status: 'CONFIRMED' }, 201],
		['3 hours, a practice booking', 180, { isPractice: true }, 201],
	])('a new page after %s: %i', async (_name, minutes, booking, status) => {
		const id = await saveBooking({ createdAt: inMinutes(-minutes), ...booking });

		const { body } = await pay(id).expect(status);

		expect(createStripeSession).toHaveBeenCalledTimes(status === 201 ? 1 : 0);
		if (status === 409) {
			expect(body.message).toBe(TIME_OVER);
			expect(await statusOf(id)).toBe('CANCELED');
		}
	});

	it('an open page is given again also after 31 minutes', async () => {
		const id = await saveBooking(
			{ createdAt: inMinutes(-31) },
			{ stripeSessionId: saveStripePage('cs_old', 'open'), expiresAt: inMinutes(4) },
		);
		const { body } = await pay(id).expect(201);
		expect(body.sessionUrl).toBe('https://checkout.stripe.com/c/pay/cs_old');
	});

	it('a page that Stripe closed early is not replaced after 31 minutes', async () => {
		const id = await saveBooking(
			{ createdAt: inMinutes(-31) },
			{ stripeSessionId: saveStripePage('cs_old', 'expired'), expiresAt: inMinutes(4) },
		);
		const { body } = await pay(id).expect(409);
		expect(body.message).toBe(TIME_OVER);
		expect(createStripeSession).not.toHaveBeenCalled();
	});

	it('a second click after 31 minutes gets the page that the first one asked for', async () => {
		const expiresAt = inMinutes(34);
		const id = await saveBooking({ createdAt: inMinutes(-31) }, { expiresAt });
		await pay(id).expect(201);
		const payment = await prisma.payment.findUniqueOrThrow({ where: { bookingId: id } });
		expect(payment.expiresAt).toEqual(expiresAt);
	});

	it('the time ends while the page is being opened: the booking stays', async () => {
		const id = await saveBooking();
		const open = createStripeSession.getMockImplementation();
		createStripeSession.mockImplementationOnce(async (...args: unknown[]) => {
			await prisma.booking.update({ where: { id }, data: { createdAt: inMinutes(-31) } });
			await send('get', '/bookings/my').expect(200);
			return open?.(...args);
		});

		await pay(id).expect(201);

		expect(await statusOf(id)).toBe('PENDING');
	});

	it('a stranger who tries to pay learns nothing and changes nothing', async () => {
		const id = await saveBooking({ createdAt: inMinutes(-31) });
		const stranger = await createUser(app, 'stranger@test.com');
		const { body } = await send('post', '/payments', { bookingId: id }, stranger).expect(403);
		expect(body.message).toBe('You can only pay for your own bookings');
		expect(await statusOf(id)).toBe('PENDING');
	});
});
