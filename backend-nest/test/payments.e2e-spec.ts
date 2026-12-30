import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { BookingStatus, PaymentStatus, Prisma, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	closeStripeSession,
	createStripeRefund,
	payOnPage,
	readStripeSession,
	refusedByStripe,
	resetStripe,
	saveStripePage,
	sendPaidEvent,
	sendRefundEvent,
	sendStripeEvent,
	stripeRefunds,
} from './fake-stripe';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	dayIn,
	startTestApp,
} from './test-app';

const PAGE = 'cs_page';

let app: NestExpressApplication;
let prisma: PrismaService;
let guest: User;
let listingId: number;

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
});

const saveBooking = async (
	status: BookingStatus = 'PENDING',
	payment: Partial<Prisma.PaymentUncheckedCreateInput> | null = {},
): Promise<number> => {
	const { id } = await prisma.booking.create({
		data: {
			accommodationId: listingId,
			userId: guest.id,
			status,
			checkInDate: new Date(dayIn(30)),
			checkOutDate: new Date(dayIn(32)),
			totalPrice: 400,
			...(payment && {
				payment: { create: { amount: 400, stripeSessionId: PAGE, ...payment } },
			}),
		},
	});
	return id;
};
const read = (id: number) =>
	prisma.booking.findUniqueOrThrow({ where: { id }, include: { payment: true } });
const statuses = async (id: number) => {
	const { status, payment } = await read(id);
	return [status, payment?.status];
};
const post = (path: string, bookingId: number, who = guest) =>
	request(app.getHttpServer())
		.post(path)
		.set('Authorization', authHeader(app, who))
		.send({ bookingId });
const cancel = (id: number) =>
	request(app.getHttpServer())
		.put(`/bookings/${id}`)
		.set('Authorization', authHeader(app, guest))
		.send({ status: 'CANCELED' });
const check = (bookingId: number, who = guest) => post('/payments/check', bookingId, who);

describe('Stripe reports the money (e2e)', () => {
	it.each<[BookingStatus, BookingStatus, PaymentStatus]>([
		['PENDING', 'CONFIRMED', 'PAID'],
		['CONFIRMED', 'CONFIRMED', 'PAID'],
		['COMPLETED', 'COMPLETED', 'PAID'],
		['CANCELED', 'CANCELED', 'REFUNDED'],
	])('a booking that is %s becomes %s, its payment %s', async (from, to, payment) => {
		saveStripePage(PAGE, 'complete');
		const id = await saveBooking(from);

		await sendPaidEvent(app, PAGE).expect(201);
		const after = await read(id);
		expect([after.status, after.payment?.status]).toEqual([to, payment]);

		// Stripe may send the same event again, and the guest may ask as well
		await sendPaidEvent(app, PAGE).expect(201);
		await check(id).expect(200);
		expect(await read(id)).toEqual(after);
		expect(stripeRefunds).toHaveLength(payment === 'REFUNDED' ? 1 : 0);
	});

	it.each<PaymentStatus>(['FAILED', 'CANCELED'])(
		'money for a payment that was %s is recorded',
		async (status) => {
			saveStripePage(PAGE, 'complete');
			const id = await saveBooking('PENDING', { status });
			await sendPaidEvent(app, PAGE).expect(201);
			expect(await statuses(id)).toEqual(['CONFIRMED', 'PAID']);
		},
	);

	it('two events and a question of the guest at once: one refund', async () => {
		saveStripePage(PAGE, 'complete');
		const id = await saveBooking('CANCELED');

		const answers = await Promise.all([
			sendPaidEvent(app, PAGE),
			sendPaidEvent(app, PAGE),
			check(id),
		]);

		expect(answers.map(({ status }) => status)).toEqual([201, 201, 200]);
		expect(await statuses(id)).toEqual(['CANCELED', 'REFUNDED']);
		expect(stripeRefunds).toHaveLength(1);
	});

	it('changes nothing when the signature is wrong', async () => {
		saveStripePage(PAGE, 'complete');
		const id = await saveBooking();
		const { body } = await sendPaidEvent(app, PAGE, 'whsec_of_somebody_else').expect(400);
		expect(body.message).toBe('Invalid webhook signature');
		expect(await statuses(id)).toEqual(['PENDING', 'PENDING']);
	});

	it('a page of another copy of the site changes nothing, whatever number it names', async () => {
		saveStripePage(PAGE, 'open');
		saveStripePage('cs_other', 'complete');
		const id = await saveBooking();
		const before = await read(id);

		await sendStripeEvent(app, 'checkout.session.completed', {
			id: 'cs_other',
			payment_status: 'paid',
			metadata: { paymentId: String(before.payment?.id) },
		}).expect(201);
		await sendRefundEvent(app, 'refund.created', 'cs_other').expect(201);

		expect(await read(id)).toEqual(before);
		expect(readStripeSession).not.toHaveBeenCalled();
	});

	it('an event of a page that is not paid, or of another kind, changes nothing', async () => {
		saveStripePage(PAGE, 'open');
		const id = await saveBooking();
		const page = { id: PAGE, payment_status: 'unpaid' };
		await sendStripeEvent(app, 'checkout.session.completed', page).expect(201);
		await sendStripeEvent(app, 'checkout.session.expired', page).expect(201);
		await sendStripeEvent(app, 'refund.created', { id: 're', payment_intent: null }).expect(201);
		expect(await statuses(id)).toEqual(['PENDING', 'PENDING']);
	});

	it('Stripe is silent: 502, so that the event comes again', async () => {
		saveStripePage(PAGE, 'complete');
		const id = await saveBooking();
		readStripeSession.mockRejectedValueOnce(new Error('timeout'));

		await sendPaidEvent(app, PAGE).expect(502);
		expect(await statuses(id)).toEqual(['PENDING', 'PENDING']);

		await sendPaidEvent(app, PAGE).expect(201);
		expect(await statuses(id)).toEqual(['CONFIRMED', 'PAID']);
	});

	it.each<[string, (id: number) => request.Test, number, number]>([
		['the same event', () => sendPaidEvent(app, PAGE), 502, 201],
		['a question of the guest', (id) => check(id), 502, 200],
	])('the refund did not go through: %s repeats it', async (_name, again, failed, done) => {
		saveStripePage(PAGE, 'complete');
		const id = await saveBooking('CANCELED');
		createStripeRefund.mockRejectedValueOnce(new Error('500'));

		await again(id).expect(failed);
		expect(await statuses(id)).toEqual(['CANCELED', 'PAID']);

		await again(id).expect(done);
		expect(await statuses(id)).toEqual(['CANCELED', 'REFUNDED']);
		expect(stripeRefunds).toHaveLength(1);
	});
});

describe('Money of a wrong sum (e2e)', () => {
	it.each<[string, number, string]>([
		['another amount', 8_000, 'uah'],
		['another currency', 40_000, 'eur'],
	])('%s: it goes back, and the guest can pay anew', async (_name, amount, currency) => {
		saveStripePage(PAGE, 'complete', amount, currency);
		const id = await saveBooking();

		await sendPaidEvent(app, PAGE).expect(201);

		expect(stripeRefunds).toEqual([{ status: 'succeeded', amount }]);
		expect(await read(id)).toMatchObject({
			status: 'PENDING',
			payment: { status: 'FAILED', stripeSessionId: null, stripePaymentIntentId: null },
		});

		await sendPaidEvent(app, PAGE).expect(201);
		await post('/payments', id).expect(201);
		const { payment } = await read(id);
		payOnPage(payment?.stripeSessionId ?? '');
		await sendPaidEvent(app, payment?.stripeSessionId ?? '').expect(201);
		expect(await statuses(id)).toEqual(['CONFIRMED', 'PAID']);
	});

	it('«Pay» finds it first: the money goes back, the next click opens a new page', async () => {
		saveStripePage(PAGE, 'complete', 8_000);
		const id = await saveBooking();
		const { body } = await post('/payments', id).expect(409);
		expect(body.message).toBe('The payment page is not ready, please try again in a moment');
		await post('/payments', id).expect(201);
	});

	it('no new page until the money is back', async () => {
		saveStripePage(PAGE, 'complete', 8_000);
		const id = await saveBooking();
		createStripeRefund.mockRejectedValueOnce(new Error('500'));
		await sendPaidEvent(app, PAGE).expect(502);
		expect((await read(id)).payment).toMatchObject({ status: 'FAILED', stripeSessionId: PAGE });

		createStripeRefund.mockImplementationOnce(async () => {
			stripeRefunds.push({ status: 'pending', amount: 8_000 });
		});
		await post('/payments', id).expect(409);
		expect((await read(id)).payment).toMatchObject({ status: 'FAILED', stripeSessionId: PAGE });

		Object.assign(stripeRefunds[0] ?? {}, { status: 'succeeded' });
		await sendRefundEvent(app, 'refund.updated', PAGE).expect(201);
		expect((await read(id)).payment).toMatchObject({ status: 'FAILED', stripeSessionId: null });
	});

	it('the bank did not accept the refund: «Pay» says so, and a cancel shows it', async () => {
		saveStripePage(PAGE, 'complete', 8_000);
		const id = await saveBooking();
		createStripeRefund.mockImplementationOnce(async () => {
			stripeRefunds.push({ status: 'failed', amount: 8_000 });
		});
		await sendPaidEvent(app, PAGE).expect(201);
		const { body } = await post('/payments', id).expect(409);
		expect(body.message).toBe(
			'The bank did not accept the refund of the last payment. This booking cannot be paid again',
		);
		expect((await read(id)).payment).toMatchObject({ status: 'FAILED', stripeSessionId: PAGE });

		const canceled = await cancel(id).expect(200);
		expect(canceled.body.payment).toMatchObject({
			status: 'PAID',
			refundFailedAt: expect.any(String),
		});
		expect(createStripeRefund).toHaveBeenCalledTimes(1);
	});

	it('canceled while Stripe is silent: the money still waits for its refund', async () => {
		saveStripePage(PAGE, 'complete', 8_000);
		const id = await saveBooking();
		createStripeRefund.mockRejectedValueOnce(new Error('500'));
		await sendPaidEvent(app, PAGE).expect(502);
		closeStripeSession.mockRejectedValueOnce(new Error('timeout'));
		readStripeSession.mockRejectedValueOnce(new Error('timeout'));

		await cancel(id).expect(200);
		expect(await statuses(id)).toEqual(['CANCELED', 'PAID']);

		await cancel(id).expect(200);
		expect(await statuses(id)).toEqual(['CANCELED', 'REFUNDED']);
	});

	it('a canceled booking: all of it goes back', async () => {
		saveStripePage(PAGE, 'complete', 8_000);
		const id = await saveBooking('CANCELED');
		await sendPaidEvent(app, PAGE).expect(201);
		expect(await statuses(id)).toEqual(['CANCELED', 'REFUNDED']);
		expect(stripeRefunds).toEqual([{ status: 'succeeded', amount: 8_000 }]);
	});
});

describe('POST /payments/check (e2e)', () => {
	it.each<[string, 'open' | 'expired' | 'complete', PaymentStatus]>([
		['the guest has paid', 'complete', 'PAID'],
		['the page is open', 'open', 'PENDING'],
		['the page is closed', 'expired', 'PENDING'],
	])('%s: %s, %s', async (_name, page, expected) => {
		saveStripePage(PAGE, page);
		const id = await saveBooking();
		const { body } = await check(id).expect(200);
		expect(body).toMatchObject({ bookingId: id, amount: 400, status: expected });
		expect(body).not.toHaveProperty('booking');
		expect(body.refundFailedAt).toBeNull();
	});

	it.each<[string, BookingStatus, Partial<Prisma.PaymentUncheckedCreateInput>]>([
		['paid', 'CONFIRMED', { status: 'PAID' }],
		['refunded', 'CANCELED', { status: 'REFUNDED' }],
		['not accepted by the bank', 'CANCELED', { status: 'PAID', refundFailedAt: new Date() }],
		['without a page', 'PENDING', { stripeSessionId: null }],
	])('%s: Stripe is not asked', async (_name, status, payment) => {
		const id = await saveBooking(status, payment);
		await check(id).expect(200);
		expect(readStripeSession).not.toHaveBeenCalled();
	});

	it('Stripe is silent: 502, nothing changes', async () => {
		const id = await saveBooking();
		const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
		readStripeSession.mockRejectedValueOnce(refusedByStripe(`Wrong email: ${guest.email}`));
		const { body } = await check(id).expect(502);
		expect(body.message).toBe('Payment service temporarily unavailable');
		expect(log.mock.calls).toEqual([[expect.any(String), 'StripeInvalidRequestError 400']]);
		log.mockRestore();
		expect(await statuses(id)).toEqual(['PENDING', 'PENDING']);
	});

	it('only the owner may ask, also not a manager', async () => {
		const id = await saveBooking();
		const manager = await createUser(app, 'manager@test.com', 'MANAGER');
		await check(id, await createUser(app, 'stranger@test.com')).expect(403);
		await check(id, manager).expect(403);
		await request(app.getHttpServer()).post('/payments/check').send({ bookingId: id }).expect(401);
		expect(readStripeSession).not.toHaveBeenCalled();
	});

	it('no booking or no payment: 404, a wrong number: 400', async () => {
		await check(await saveBooking('PENDING', null)).expect(404);
		await check(999_999).expect(404);
		await check(-1).expect(400);
	});
});
