import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Accommodation, Booking, BookingStatus, PaymentStatus, User } from '@prisma/client';
import request from 'supertest';
import { BOOKING_MESSAGES } from '../src/bookings/booking-rules';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createStripeSession,
	createUser,
	dayIn,
	expectWaiting,
	sendPaidEvent,
	startTestApp,
} from './test-app';

type Role = 'customer' | 'manager';
type Method = 'get' | 'post' | 'put';

const STATUSES: BookingStatus[] = ['PENDING', 'CONFIRMED', 'CANCELED', 'COMPLETED'];
const NIGHTLY = 200;

let app: NestExpressApplication;
let prisma: PrismaService;
let people: Record<Role, User>;
let listing: Accommodation;

beforeAll(async () => {
	app = await startTestApp();
	prisma = app.get(PrismaService);
});

afterAll(async () => {
	await app.close();
});

beforeEach(async () => {
	createStripeSession.mockReset();
	createStripeSession.mockResolvedValue({ id: 'cs_test', url: 'https://checkout.stripe.com/1' });
	await clearDatabase(app);
	people = {
		customer: await createUser(app, 'customer@test.com'),
		manager: await createUser(app, 'manager@test.com', 'MANAGER'),
	};
	listing = await createAccommodation(app, people.manager.id, { dailyRate: NIGHTLY });
});

const saveBooking = (
	status: BookingStatus = 'PENDING',
	payment?: PaymentStatus,
	checkIn = 30,
): Promise<Booking> =>
	prisma.booking.create({
		data: {
			accommodationId: listing.id,
			userId: people.customer.id,
			status,
			checkInDate: new Date(dayIn(checkIn)),
			checkOutDate: new Date(dayIn(checkIn + 1)),
			totalPrice: NIGHTLY,
			...(payment && { payment: { create: { amount: NIGHTLY, status: payment } } }),
		},
	});

const read = (id: number) =>
	prisma.booking.findUniqueOrThrow({ where: { id }, include: { payment: true } });

const send = (who: Role, method: Method, path: string, body?: object) =>
	request(app.getHttpServer())
		[method](path)
		.set('Authorization', authHeader(app, people[who]))
		.send(body);

const change = (who: Role, id: number, body: object) => send(who, 'put', `/bookings/${id}`, body);
const pay = (bookingId: number) => send('customer', 'post', '/payments', { bookingId });
const book = (from: number, to: number) =>
	send('customer', 'post', '/bookings', {
		accommodationId: listing.id,
		checkInDate: dayIn(from),
		checkOutDate: dayIn(to),
	});

describe('Statuses (e2e)', () => {
	// Written out here and not taken from the code, so that a mistake in its table fails a test
	const ALLOWED: Record<Role, Record<'unpaid' | 'paid', Partial<Record<string, string[]>>>> = {
		customer: {
			unpaid: { PENDING: ['CANCELED'], CONFIRMED: ['CANCELED'] },
			paid: {},
		},
		manager: {
			unpaid: { PENDING: ['CONFIRMED', 'CANCELED'], CONFIRMED: ['COMPLETED', 'CANCELED'] },
			paid: { PENDING: ['CONFIRMED'], CONFIRMED: ['COMPLETED'] },
		},
	};
	const cases = (['customer', 'manager'] as const).flatMap((who) =>
		(['unpaid', 'paid'] as const).flatMap((money) =>
			STATUSES.map((from): [Role, 'unpaid' | 'paid', BookingStatus] => [who, money, from]),
		),
	);

	it.each(cases)('%s, %s, from %s', async (who, money, from) => {
		for (const next of STATUSES) {
			const { id } = await saveBooking(from, money === 'paid' ? 'PAID' : undefined);
			const before = await read(id);

			const { status } = await change(who, id, { status: next });

			const isAllowed = next === from || ALLOWED[who][money][from]?.includes(next);
			const refusal = who === 'customer' && next !== 'CANCELED' ? 403 : 409;
			expect([next, status]).toEqual([next, isAllowed ? 200 : refusal]);
			const after = await read(id);
			expect(after.status).toBe(isAllowed ? next : from);
			if (!isAllowed) expect(after).toEqual(before);
		}
	});

	it('an empty status is refused', async () => {
		const { id } = await saveBooking();
		await change('manager', id, { status: null }).expect(409);
		expect((await read(id)).status).toBe('PENDING');
	});

	it('a customer cancels until the day before check-in', async () => {
		const tomorrow = await saveBooking('CONFIRMED', undefined, 1);
		await change('customer', tomorrow.id, { status: 'CANCELED' }).expect(200);

		const today = await saveBooking('CONFIRMED', undefined, 0);
		const { body } = await change('customer', today.id, { status: 'CANCELED' }).expect(409);
		expect(body.message).toBe(BOOKING_MESSAGES.tooLate);
		await change('manager', today.id, { status: 'CANCELED' }).expect(200);
	});
});

describe('Dates (e2e)', () => {
	it('keeps the limits when a booking is made', async () => {
		await book(10, 71).expect(400);
		await book(366, 367).expect(400);
		await book(-1, 2).expect(400);
		const { body } = await send('customer', 'post', '/bookings', {
			accommodationId: listing.id,
			checkInDate: dayIn(1),
			checkOutDate: '9999-12-31',
		}).expect(400);
		expect(body.message).toBe(BOOKING_MESSAGES.tooLong);
		expect(await prisma.booking.count()).toBe(0);

		await book(10, 70).expect(201);
		await book(365, 366).expect(201);
	});

	it('keeps the same limits when the dates move', async () => {
		const { id } = await saveBooking();
		const before = await read(id);
		for (const [from, to] of [
			[10, 71],
			[366, 367],
		] as const) {
			await change('customer', id, { checkInDate: dayIn(from), checkOutDate: dayIn(to) }).expect(
				400,
			);
		}
		expect(await read(id)).toEqual(before);
	});

	it.each<PaymentStatus>(['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'CANCELED'])(
		'one paid night does not become thirty: payment %s',
		async (payment) => {
			const { id } = await saveBooking('PENDING', payment);
			const before = await read(id);

			for (const who of ['customer', 'manager'] as const) {
				const { body } = await change(who, id, { checkOutDate: dayIn(60) }).expect(409);
				expect(body.message).toBe(BOOKING_MESSAGES.datesFixed);
			}
			expect(await read(id)).toEqual(before);
		},
	);

	it.each<BookingStatus>(['CONFIRMED', 'CANCELED', 'COMPLETED'])(
		'do not change in a booking that is %s',
		async (status) => {
			const { id } = await saveBooking(status);
			await change('manager', id, { checkOutDate: dayIn(33) }).expect(409);
		},
	);

	it('do not move on the day of check-in, so that a late guest cannot cancel after that', async () => {
		const { id } = await saveBooking('PENDING', undefined, 0);
		const dates = { checkInDate: dayIn(10), checkOutDate: dayIn(11) };
		const { body } = await change('customer', id, dates).expect(409);
		expect(body.message).toBe(BOOKING_MESSAGES.tooLate);
		await change('manager', id, dates).expect(200);
	});

	it('do not change together with the status, but may come unchanged', async () => {
		const { id } = await saveBooking();
		const before = await read(id);
		await change('manager', id, { status: 'CONFIRMED', checkOutDate: dayIn(33) }).expect(400);
		expect(await read(id)).toEqual(before);

		await change('manager', id, {
			status: 'CONFIRMED',
			checkInDate: dayIn(30),
			checkOutDate: dayIn(31),
		}).expect(200);
	});
});

describe('Start of a payment (e2e)', () => {
	it.each<[string, BookingStatus, Accommodation['status'], number]>([
		['a waiting booking', 'PENDING', 'PERMITTED', 201],
		['a confirmed booking', 'CONFIRMED', 'PERMITTED', 201],
		['a listing whose edit waits for approval', 'PENDING', 'REQUIRES_VERIFICATION', 201],
		['a canceled booking', 'CANCELED', 'PERMITTED', 400],
		['a completed booking', 'COMPLETED', 'PERMITTED', 409],
		['a rejected listing', 'PENDING', 'REJECTED', 409],
	])('%s', async (_name, status, listingStatus, expected) => {
		const { id } = await saveBooking(status);
		await prisma.accommodation.update({
			where: { id: listing.id },
			data: { status: listingStatus },
		});

		await pay(id).expect(expected);

		expect(await prisma.payment.count()).toBe(expected === 201 ? 1 : 0);
		expect(createStripeSession).toHaveBeenCalledTimes(expected === 201 ? 1 : 0);
	});
});

describe('Two requests at once (e2e)', () => {
	/** Holds the booking until both requests wait for it, so they always pass in this order. */
	const inOrder = async (id: number, first: () => request.Test, second: () => request.Test) => {
		const start = async (send: () => request.Test) => (await send()).status;
		let answers: Promise<number>[] = [];
		await prisma.$transaction(async (tx) => {
			await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
			answers = [start(first)];
			await expectWaiting(prisma, 1);
			answers.push(start(second));
			await expectWaiting(prisma, 2);
		});
		return Promise.all(answers);
	};

	const stretch = (id: number) => () => change('customer', id, { checkOutDate: dayIn(33) });
	const cancel = (id: number) => () => change('customer', id, { status: 'CANCELED' });
	const paidEvent = (paymentId: number | undefined) => () => sendPaidEvent(app, paymentId ?? 0);

	it('new dates, then a payment: the guest pays the new total', async () => {
		const { id } = await saveBooking();
		expect(await inOrder(id, stretch(id), () => pay(id))).toEqual([200, 201]);
		const { totalPrice, payment } = await read(id);
		expect([Number(totalPrice), Number(payment?.amount)]).toEqual([3 * NIGHTLY, 3 * NIGHTLY]);
	});

	it('a payment, then new dates: the dates stay', async () => {
		const { id, checkOutDate } = await saveBooking();
		expect(await inOrder(id, () => pay(id), stretch(id))).toEqual([201, 409]);
		const after = await read(id);
		expect(after.checkOutDate).toEqual(checkOutDate);
		expect([Number(after.totalPrice), Number(after.payment?.amount)]).toEqual([NIGHTLY, NIGHTLY]);
	});

	it('new dates twice: the second change keeps the day that it did not name', async () => {
		const { id } = await saveBooking();
		const move = () => change('customer', id, { checkInDate: dayIn(35), checkOutDate: dayIn(36) });
		const leaveLater = () => change('customer', id, { checkOutDate: dayIn(38) });

		expect(await inOrder(id, move, leaveLater)).toEqual([200, 200]);
		const { checkInDate, checkOutDate, totalPrice } = await read(id);
		expect([checkInDate, checkOutDate]).toEqual([new Date(dayIn(35)), new Date(dayIn(38))]);
		expect(Number(totalPrice)).toBe(3 * NIGHTLY);
	});

	it('two cancels: the second one has nothing to do', async () => {
		const { id } = await saveBooking();
		expect(await inOrder(id, cancel(id), cancel(id))).toEqual([200, 200]);
	});

	it('two payments: only one starts', async () => {
		const { id } = await saveBooking();
		expect(
			await inOrder(
				id,
				() => pay(id),
				() => pay(id),
			),
		).toEqual([201, 400]);
		expect(createStripeSession).toHaveBeenCalledTimes(1);
	});

	it('Stripe reports the money, then the guest cancels: the booking stays', async () => {
		const { id } = await saveBooking('PENDING', 'PENDING');
		const { payment } = await read(id);
		expect(await inOrder(id, paidEvent(payment?.id), cancel(id))).toEqual([201, 409]);
		expect(await read(id)).toMatchObject({ status: 'CONFIRMED', payment: { status: 'PAID' } });
	});

	it('the guest cancels, then Stripe reports the money: the payment is recorded', async () => {
		const { id } = await saveBooking('PENDING', 'PENDING');
		const { payment } = await read(id);
		expect(await inOrder(id, cancel(id), paidEvent(payment?.id))).toEqual([200, 201]);
		expect(await read(id)).toMatchObject({ status: 'CANCELED', payment: { status: 'PAID' } });
	});

	it('Stripe reports the money, then the payment is canceled: it stays paid', async () => {
		const { id } = await saveBooking('PENDING', 'PENDING');
		const { payment } = await read(id);
		const cancelPayment = () => send('customer', 'get', `/payments/cancel?id=${payment?.id}`);
		expect(await inOrder(id, paidEvent(payment?.id), cancelPayment)).toEqual([201, 400]);
		expect((await read(id)).payment?.status).toBe('PAID');
	});

	it('Stripe reports the money, then «Retry»: no second payment', async () => {
		const { id } = await saveBooking('PENDING', 'CANCELED');
		const { payment } = await read(id);
		expect(await inOrder(id, paidEvent(payment?.id), () => pay(id))).toEqual([201, 400]);
		expect(await read(id)).toMatchObject({
			status: 'CONFIRMED',
			payment: { id: payment?.id, status: 'PAID' },
		});
	});

	it('«Retry», then Stripe reports the old payment: the new one is not marked as paid', async () => {
		const { id } = await saveBooking('PENDING', 'CANCELED');
		const { payment } = await read(id);
		expect(await inOrder(id, () => pay(id), paidEvent(payment?.id))).toEqual([201, 201]);
		const after = await read(id);
		expect(after).toMatchObject({ status: 'PENDING', payment: { status: 'PENDING' } });
		expect(after.payment?.id).not.toBe(payment?.id);
	});

	it('a listing that is being rejected takes no booking and no new dates', async () => {
		const { id } = await saveBooking();
		let answers: Promise<request.Response>[] = [];
		await prisma.$transaction(async (tx) => {
			await tx.accommodation.update({ where: { id: listing.id }, data: { status: 'REJECTED' } });
			answers = [book(40, 42), stretch(id)()].map((test) => test.then((response) => response));
			await expectWaiting(prisma, 2);
		});

		for (const { status, body } of await Promise.all(answers)) {
			expect([status, body.message]).toEqual([400, 'Accommodation is not available for booking']);
		}
		expect(await prisma.booking.count()).toBe(1);
	});
});
