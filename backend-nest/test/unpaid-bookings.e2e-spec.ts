import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { BookingStatus, Prisma, User } from '@prisma/client';
import request from 'supertest';
import { SettlementService } from '../src/payments/settlement.service';
import { UnpaidBookingsService } from '../src/payments/unpaid-bookings.service';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	readStripeSession,
	resetStripe,
	saveStripePage,
	stripePages,
	stripeRefunds,
} from './fake-stripe';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	dayIn,
	errorOfQuery,
	startTestApp,
} from './test-app';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const PAGE = 'cs_page';

type PaymentData = Partial<Prisma.PaymentUncheckedCreateInput>;
type BookingData = Partial<Prisma.BookingUncheckedCreateInput>;

let app: NestExpressApplication;
let prisma: PrismaService;
let people: Record<'owner' | 'guest' | 'other' | 'manager', User>;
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
	Object.assign(app.get(UnpaidBookingsService), { silentUntil: 0 });
	await clearDatabase(app);
	people = {
		owner: await createUser(app, 'owner@test.com'),
		guest: await createUser(app, 'guest@test.com'),
		other: await createUser(app, 'other@test.com'),
		manager: await createUser(app, 'manager@test.com', 'MANAGER'),
	};
	listingId = (await createAccommodation(app, people.owner.id)).id;
	nextDay = 10;
});

afterEach(() => {
	jest.restoreAllMocks();
});

const ago = (minutes: number): Date => new Date(Date.now() - minutes * MINUTE);

/** Made 31 minutes ago, each one for its own days. */
const saveBooking = async (
	payment: PaymentData | null = null,
	booking: BookingData = {},
): Promise<number> => {
	const from = nextDay++;
	const { id } = await prisma.booking.create({
		data: {
			accommodationId: listingId,
			userId: people.guest.id,
			checkInDate: new Date(dayIn(from)),
			checkOutDate: new Date(dayIn(from + 1)),
			totalPrice: 400,
			createdAt: ago(31),
			...(payment && { payment: { create: { amount: 400, ...payment } } }),
			...booking,
		},
	});
	return id;
};
const withPage = (page = PAGE, data: PaymentData = {}): PaymentData => ({
	stripeSessionId: page,
	expiresAt: ago(1),
	...data,
});
const read = async (id: number) => {
	const { status, payment } = await prisma.booking.findUniqueOrThrow({
		where: { id },
		include: { payment: true },
	});
	return [status, payment?.status];
};
const send = (
	who: keyof typeof people,
	method: 'get' | 'post' | 'put' | 'delete',
	path: string,
	body?: object,
) =>
	request(app.getHttpServer())
		[method](path)
		.set('Authorization', authHeader(app, people[who]))
		.send(body);
const list = () => send('guest', 'get', '/bookings/my').expect(200);
const bookedDays = () =>
	request(app.getHttpServer()).get(`/accommodations/${listingId}/booked-dates`).expect(200);
const pay = (bookingId: number) => send('guest', 'post', '/payments', { bookingId });

describe('How long an unpaid booking holds its dates (e2e)', () => {
	it.each<[string, PaymentData | null]>([
		['no payment', null],
		['a payment that waits without a page', {}],
		['a failed payment', { status: 'FAILED' }],
		['a canceled payment', { status: 'CANCELED' }],
	])('%s: 29 minutes yes, 31 minutes no', async (_name, payment) => {
		const young = await saveBooking(payment, { createdAt: ago(29) });
		const old = await saveBooking(payment);

		const { body } = await list();

		expect(body.content.map((one: { status: string }) => one.status).sort()).toEqual([
			'CANCELED',
			'PENDING',
		]);
		expect((await read(young))[0]).toBe('PENDING');
		const status = payment?.status ?? 'CANCELED';
		expect(await read(old)).toEqual(['CANCELED', payment ? status : undefined]);
	});

	it.each<[string, PaymentData | null, BookingData]>([
		['confirmed by a manager', null, { status: 'CONFIRMED' }],
		['a practice booking of the demo', null, { isPractice: true }],
		['paid', { status: 'PAID' }, {}],
		['refunded', { status: 'REFUNDED' }, {}],
		['its Stripe page is open', withPage(PAGE, { expiresAt: new Date(Date.now() + DAY) }), {}],
		['its page is being opened', { expiresAt: new Date(Date.now() + DAY) }, {}],
	])('%s: it stays, and Stripe is not asked', async (_name, payment, booking) => {
		const id = await saveBooking(payment, booking);
		const before = await read(id);

		await list();

		expect(await read(id)).toEqual(before);
		expect(readStripeSession).not.toHaveBeenCalled();
	});

	it.each<[string, () => request.Test]>([
		['the list of its guest', () => send('guest', 'get', '/bookings/my')],
		['the list of a manager', () => send('manager', 'get', '/bookings')],
		['the payments of its guest', () => send('guest', 'get', '/payments')],
		['the payments for a manager', () => send('manager', 'get', '/payments')],
		['booked days', bookedDays],
	])('%s frees the dates before it answers', async (_name, ask) => {
		const id = await saveBooking({});
		await ask().expect(200);
		expect(await read(id)).toEqual(['CANCELED', 'CANCELED']);
	});

	it('the page of the booking shows that it is canceled', async () => {
		const id = await saveBooking();
		const { body } = await send('guest', 'get', `/bookings/${id}`).expect(200);
		expect(body.status).toBe('CANCELED');
	});

	it('the booked days do not have it any more', async () => {
		await saveBooking();
		expect((await bookedDays()).body).toEqual([]);
	});

	it('another guest books these days', async () => {
		const id = await saveBooking();
		const stay = { checkInDate: dayIn(10), checkOutDate: dayIn(11) };
		await send('other', 'post', '/bookings', { accommodationId: listingId, ...stay }).expect(201);
		expect((await read(id))[0]).toBe('CANCELED');
	});

	it('a manager is too late to confirm it, its guest cancels it without an error', async () => {
		const id = await saveBooking();
		const other = await saveBooking();
		await send('manager', 'put', `/bookings/${id}`, { status: 'CONFIRMED' }).expect(409);
		await send('guest', 'put', `/bookings/${other}`, { status: 'CANCELED' }).expect(200);
		expect([await read(id), await read(other)]).toEqual([
			['CANCELED', undefined],
			['CANCELED', undefined],
		]);
	});

	it('its guest may delete it at once', async () => {
		const id = await saveBooking();
		await send('guest', 'delete', `/bookings/${id}`).expect(200);
	});

	it.each([
		['the listing', () => `/accommodations/${listingId}`],
		['the owner of the listing', () => `/users/${people.owner.id}`],
	])('%s can be deleted', async (_name, path) => {
		await saveBooking();
		await send('manager', 'delete', path()).expect(200);
	});

	it('a booking that somebody changes right now is skipped, nobody waits for it', async () => {
		const id = await saveBooking();
		await prisma.$transaction(async (tx) => {
			await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
			await list();
		});
		expect((await read(id))[0]).toBe('PENDING');
	});
});

describe('Stripe is asked before the dates are freed (e2e)', () => {
	it.each<[string, Date | null]>([
		['its time is over', ago(1)],
		['no end time, from the old API', null],
	])('a closed page, %s: canceled', async (_name, expiresAt) => {
		saveStripePage(PAGE, 'expired');
		const id = await saveBooking(withPage(PAGE, { expiresAt }));
		await list();
		expect(await read(id)).toEqual(['CANCELED', 'CANCELED']);
	});

	it.each([
		['over', ago(1)],
		['empty', null],
	])(
		'an open page, the end time is %s: it stays, the time of Stripe is saved',
		async (_name, expiresAt) => {
			saveStripePage(PAGE, 'open');
			const id = await saveBooking(withPage(PAGE, { expiresAt }));

			await list();
			await list();

			expect(await read(id)).toEqual(['PENDING', 'PENDING']);
			const payment = await prisma.payment.findUniqueOrThrow({ where: { bookingId: id } });
			expect(Number(payment.expiresAt) / 1000).toBe(stripePages.get(PAGE)?.expires_at);
			expect(readStripeSession).toHaveBeenCalledTimes(1);
		},
	);

	it('paid, and the event never came: confirmed', async () => {
		saveStripePage(PAGE, 'complete');
		const id = await saveBooking(withPage());
		await list();
		expect(await read(id)).toEqual(['CONFIRMED', 'PAID']);
	});

	it('a wrong sum came: the booking is canceled, the money goes back', async () => {
		saveStripePage(PAGE, 'complete', 100);
		const id = await saveBooking(withPage());
		await list();
		expect((await read(id))[0]).toBe('CANCELED');
		expect(stripeRefunds).toEqual([{ status: 'succeeded', amount: 100 }]);
	});

	it('a wrong sum that the bank did not take back does not hold the dates', async () => {
		saveStripePage(PAGE, 'complete', 100);
		stripeRefunds.push({ status: 'failed', amount: 100 });
		const id = await saveBooking(
			withPage(PAGE, { status: 'FAILED', stripePaymentIntentId: `pi_${PAGE}` }),
		);

		await list();

		expect(await read(id)).toEqual(['CANCELED', 'PAID']);
		const payment = await prisma.payment.findUniqueOrThrow({ where: { bookingId: id } });
		expect(payment.refundFailedAt).not.toBeNull();
	});

	it('Stripe does not answer about a wrong sum: the dates are free in about 3 s, the money waits', async () => {
		readStripeSession.mockImplementation(() => new Promise(() => {}));
		const id = await saveBooking(
			withPage(PAGE, { status: 'FAILED', stripePaymentIntentId: `pi_${PAGE}` }),
		);
		const start = Date.now();
		await list();
		expect(Date.now() - start).toBeLessThan(4000);
		expect(await read(id)).toEqual(['CANCELED', 'PAID']);
	}, 10_000);

	it('an error of ours while the money goes back does not break the list', async () => {
		jest
			.spyOn(app.get(SettlementService), 'finishCancel')
			.mockRejectedValue(await errorOfQuery(prisma, 'private'));
		const log = jest.spyOn(Logger.prototype, 'error');
		const id = await saveBooking(
			withPage(PAGE, { status: 'FAILED', stripePaymentIntentId: `pi_${PAGE}` }),
		);
		await list();
		expect(log).toHaveBeenCalledWith(
			`Booking #${id} is canceled, its money is not returned`,
			'PrismaClientKnownRequestError P2010 22P02',
		);
	});

	it('an error of ours while the page is checked does not break the list', async () => {
		const settlement = app.get(SettlementService);
		jest.spyOn(settlement, 'readPageOf').mockRejectedValue(await errorOfQuery(prisma, 'private'));
		const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
		await saveBooking(withPage(PAGE));
		await list();
		expect(log.mock.calls).toEqual([
			[expect.stringContaining('is not checked'), 'PrismaClientKnownRequestError P2010 22P02'],
		]);
	});

	it('hundreds of bookings are canceled at once', async () => {
		const createdAt = ago(31);
		await prisma.booking.createMany({
			data: Array.from({ length: 2000 }, (_, index) => ({
				accommodationId: listingId,
				userId: people.guest.id,
				checkInDate: new Date(dayIn(index)),
				checkOutDate: new Date(dayIn(index + 1)),
				totalPrice: 400,
				createdAt,
			})),
		});
		expect((await bookedDays()).body).toEqual([]);
	}, 20_000);

	it('confirmed while Stripe was asked: it stays', async () => {
		saveStripePage(PAGE, 'expired');
		const id = await saveBooking(withPage());
		readStripeSession.mockImplementationOnce(async () => {
			await prisma.booking.update({ where: { id }, data: { status: 'CONFIRMED' } });
			return stripePages.get(PAGE);
		});
		await list();
		expect((await read(id))[0]).toBe('CONFIRMED');
	});

	it('the pages of other guests and other listings are not asked about', async () => {
		const otherListing = (await createAccommodation(app, people.owner.id)).id;
		await saveBooking(withPage(saveStripePage('cs_other', 'expired')), {
			accommodationId: otherListing,
			userId: people.other.id,
		});
		await saveBooking(withPage(saveStripePage(PAGE, 'expired')));

		await list();
		await bookedDays();

		expect(readStripeSession.mock.calls.map(([id]) => id)).toEqual([PAGE]);
	});

	it('the list of a manager asks about 5 pages, the oldest first, and the next time about the rest', async () => {
		const ids: number[] = [];
		for (let index = 0; index < 7; index++) {
			ids.push(await saveBooking(withPage(saveStripePage(`cs_${index}`, 'expired'))));
		}
		const freed = async () => {
			await send('manager', 'get', '/bookings').expect(200);
			return Promise.all(ids.map(async (id) => (await read(id))[0] === 'CANCELED'));
		};

		expect(await freed()).toEqual([true, true, true, true, true, false, false]);
		expect(readStripeSession).toHaveBeenCalledTimes(5);
		expect(await freed()).toEqual(ids.map(() => true));
	});
});

describe('A page that Stripe does not know (e2e)', () => {
	const cases: [string, Date | null, number, boolean][] = [
		['ahead', new Date(Date.now() + DAY), 60, false],
		['over', ago(1), 60, true],
		['empty, written 23 hours ago', null, 23 * 60, false],
		['empty, written 25 hours ago', null, 25 * 60, true],
	];
	const saveUnknown = (status: BookingStatus, expiresAt: Date | null, minutes: number) =>
		saveBooking(withPage(PAGE, { expiresAt, updatedAt: ago(minutes) }), { status });

	it.each(cases)('the hold is over, the end time is %s', async (_name, end, minutes, isClosed) => {
		const id = await saveUnknown('PENDING', end, minutes);
		await list();
		const expected = isClosed ? 'CANCELED' : 'PENDING';
		expect(await read(id)).toEqual([expected, expected]);
	});

	it.each(cases)('«Pay», the end time is %s', async (_name, end, minutes, isClosed) => {
		// A manager has confirmed it, so its guest may pay at any hour
		const id = await saveUnknown('CONFIRMED', end, minutes);
		const before = await prisma.payment.findUnique({ where: { bookingId: id } });

		await pay(id).expect(isClosed ? 201 : 502);

		const after = await prisma.payment.findUnique({ where: { bookingId: id } });
		if (isClosed) {
			expect(after).toMatchObject({ status: 'PENDING', stripeSessionId: 'cs_test_1' });
		} else {
			expect(after).toEqual(before);
		}
	});

	it('the log names the payment and the page: somebody could have paid there', async () => {
		const log = jest.spyOn(Logger.prototype, 'error');
		const id = await saveUnknown('PENDING', ago(1), 60);
		const payment = await prisma.payment.findUniqueOrThrow({ where: { bookingId: id } });

		await list();

		expect(log).toHaveBeenCalledWith(
			expect.stringMatching(new RegExp(`Payment #${payment.id}:.* ${PAGE}, it counts as closed`)),
		);
	});

	it('money of a wrong sum is on it: «Pay» does not forget the page', async () => {
		const id = await saveBooking(
			withPage(PAGE, { status: 'FAILED', stripePaymentIntentId: 'pi_1' }),
			{ status: 'CONFIRMED' },
		);
		await pay(id).expect(502);
		const payment = await prisma.payment.findUniqueOrThrow({ where: { bookingId: id } });
		expect(payment).toMatchObject({ status: 'FAILED', stripeSessionId: PAGE });
	});
});

describe('Stripe is silent (e2e)', () => {
	it('three pages: an answer in about 3 s, the next read does not ask, after a minute it does', async () => {
		readStripeSession.mockImplementation(() => new Promise(() => {}));
		const ids: number[] = [];
		for (const page of ['cs_1', 'cs_2', 'cs_3']) ids.push(await saveBooking(withPage(page)));
		const withoutPage = await saveBooking({});

		const start = Date.now();
		await list();
		const waited = Date.now() - start;

		expect(waited).toBeGreaterThan(2500);
		expect(waited).toBeLessThan(4000);
		expect(readStripeSession).toHaveBeenCalledTimes(3);
		expect(readStripeSession).toHaveBeenCalledWith('cs_1', { timeout: 3000, maxNetworkRetries: 0 });
		for (const id of ids) expect(await read(id)).toEqual(['PENDING', 'PENDING']);
		expect((await read(withoutPage))[0]).toBe('CANCELED');

		const late = await saveBooking();
		const again = Date.now();
		await list();
		await bookedDays();
		await send('manager', 'get', '/bookings').expect(200);
		expect(Date.now() - again).toBeLessThan(1000);
		expect(readStripeSession).toHaveBeenCalledTimes(3);
		expect((await read(late))[0]).toBe('CANCELED');

		const inAMinute = Date.now() + MINUTE + 1000;
		jest.spyOn(Date, 'now').mockReturnValue(inAMinute);
		readStripeSession.mockRejectedValue(new Error('timeout'));
		await list();
		expect(readStripeSession).toHaveBeenCalledTimes(6);
	}, 15_000);

	it('the answer «paid» comes after the deadline: first nothing changes, then it is recorded', async () => {
		saveStripePage(PAGE, 'complete');
		const id = await saveBooking(withPage());
		let answer = () => {};
		readStripeSession.mockImplementationOnce(async () => {
			await new Promise<void>((resolve) => {
				answer = resolve;
			});
			return stripePages.get(PAGE);
		});

		await list();
		expect(await read(id)).toEqual(['PENDING', 'PENDING']);
		answer();

		for (let attempt = 0; attempt < 50 && (await read(id))[0] === 'PENDING'; attempt++) {
			await new Promise((resolve) => setTimeout(resolve, 20));
		}
		expect(await read(id)).toEqual(['CONFIRMED', 'PAID']);
	}, 10_000);

	it('an error is a silence too, but a booking still asks', async () => {
		readStripeSession.mockRejectedValue(new Error('500'));
		await saveBooking(withPage());
		await list();
		await list();
		expect(readStripeSession).toHaveBeenCalledTimes(1);

		const stay = { checkInDate: dayIn(10), checkOutDate: dayIn(11) };
		const { body } = await send('other', 'post', '/bookings', {
			accommodationId: listingId,
			...stay,
		}).expect(409);

		expect(body.message).toBe('Selected dates are not available');
		expect(readStripeSession).toHaveBeenCalledTimes(2);
	});
});
