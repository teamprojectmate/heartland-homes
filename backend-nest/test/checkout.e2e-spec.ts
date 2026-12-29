import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Accommodation, Payment, PaymentStatus, Prisma, User } from '@prisma/client';
import Stripe from 'stripe';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	closeStripeSession,
	createStripeSession,
	readStripeSession,
	resetStripe,
	saveStripePage,
	stripePages,
} from './fake-stripe';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	dayIn,
	inOrder,
	startTestApp,
} from './test-app';

const MINUTE = 60_000;
const TRY_AGAIN = 'The payment page is not ready, please try again in a moment';
const UNAVAILABLE = 'Payment service temporarily unavailable';

let app: NestExpressApplication;
let prisma: PrismaService;
let guest: User;
let listing: Accommodation;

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
	listing = await createAccommodation(app, guest.id);
});

const saveBooking = (payment?: Partial<Prisma.PaymentUncheckedCreateInput>, checkIn = 30) =>
	prisma.booking.create({
		data: {
			accommodationId: listing.id,
			userId: guest.id,
			checkInDate: new Date(dayIn(checkIn)),
			checkOutDate: new Date(dayIn(checkIn + 2)),
			totalPrice: 400,
			...(payment && { payment: { create: { amount: 400, ...payment } } }),
		},
	});

const send = (method: 'put' | 'post', path: string, body: object) =>
	request(app.getHttpServer())
		[method](path)
		.set('Authorization', authHeader(app, guest))
		.send(body);
const pay = (bookingId: number) => send('post', '/payments', { bookingId });
const cancel = (id: number) => send('put', `/bookings/${id}`, { status: 'CANCELED' });
const readPayment = (bookingId: number): Promise<Payment> =>
	prisma.payment.findUniqueOrThrow({ where: { bookingId } });
const keys = (): string[] =>
	createStripeSession.mock.calls.map(([, options]) => options.idempotencyKey);

/** Stripe takes the request and answers only when the test lets it. */
function holdStripe() {
	const answer = createStripeSession.getMockImplementation();
	const waiting: { resolve: () => void; reject: (error: Error) => void }[] = [];
	createStripeSession.mockImplementation(async (...args: unknown[]) => {
		await new Promise<void>((resolve, reject) => waiting.push({ resolve, reject }));
		return answer?.(...args);
	});
	return {
		arrived: async (count: number) => {
			for (let attempt = 0; attempt < 200 && waiting.length < count; attempt++) {
				await new Promise((resolve) => setTimeout(resolve, 10));
			}
			expect(waiting).toHaveLength(count);
		},
		letGo: (index: number) => waiting[index]?.resolve(),
		fail: (index: number) => waiting[index]?.reject(new Error('500')),
	};
}
/** A test request goes out only when somebody waits for it. */
const now = async (test: request.Test): Promise<request.Response> => test;

/** A click on «Pay» that waits for the answer of Stripe. */
async function clickAndHold() {
	const { id } = await saveBooking();
	const stripe = holdStripe();
	const click = now(pay(id));
	await stripe.arrived(1);
	// In an object: a request that is returned alone would be waited for here
	return { id, stripe, click };
}

/** The first click still waits for Stripe, its twin got an error, and a third click started anew. */
async function clickAgainAfterError() {
	const { id, stripe, click: late } = await clickAndHold();
	const failing = now(pay(id));
	await stripe.arrived(2);
	stripe.fail(1);
	expect((await failing).status).toBe(502);
	const newer = now(pay(id));
	await stripe.arrived(3);
	return { id, stripe, late, newer, attempt: await readPayment(id) };
}

describe('One Stripe page per payment (e2e)', () => {
	it('opens a page for 35 minutes with the email of the guest', async () => {
		const { id } = await saveBooking();
		const before = Date.now();

		const { body } = await pay(id).expect(201);

		const payment = await readPayment(id);
		expect(body).toMatchObject({ status: 'PENDING', sessionUrl: payment.sessionUrl });
		expect(payment.stripeSessionId).toBe('cs_test_1');
		const lifetime = Number(payment.expiresAt) - before;
		expect(lifetime).toBeGreaterThan(34 * MINUTE);
		expect(lifetime).toBeLessThanOrEqual(36 * MINUTE);
		expect(createStripeSession).toHaveBeenCalledWith(
			expect.objectContaining({
				customer_email: 'guest@test.com',
				expires_at: Math.floor(Number(payment.expiresAt) / 1000),
			}),
			{ idempotencyKey: `payment-${payment.id}-${Number(payment.expiresAt)}` },
		);
	});

	it('gives the same page again while it is open', async () => {
		const { id } = await saveBooking();
		const first = await pay(id).expect(201);
		const second = await pay(id).expect(201);

		expect(second.body.sessionUrl).toBe(first.body.sessionUrl);
		expect(createStripeSession).toHaveBeenCalledTimes(1);
	});

	it('two clicks at once get one page', async () => {
		const { id } = await saveBooking();
		const stripe = holdStripe();
		const clicks = [now(pay(id)), now(pay(id))];
		await stripe.arrived(2);
		stripe.letGo(0);
		stripe.letGo(1);

		const answers = await Promise.all(clicks);

		expect(answers.map(({ status }) => status)).toEqual([201, 201]);
		expect(new Set(answers.map(({ body }) => body.sessionUrl)).size).toBe(1);
		expect(new Set(keys()).size).toBe(1);
		expect(await prisma.payment.count()).toBe(1);
	});

	it('a second click while Stripe still works on the first one leaves its attempt', async () => {
		const { id, stripe, click: first } = await clickAndHold();
		createStripeSession.mockRejectedValueOnce(
			new Stripe.errors.StripeInvalidRequestError({
				type: 'invalid_request_error',
				message: 'There is currently another in-progress request using this key',
				code: 'idempotency_key_in_use',
				statusCode: 409,
			}),
		);

		const second = await pay(id).expect(409);
		expect(second.body.message).toBe(TRY_AGAIN);
		expect((await readPayment(id)).status).toBe('PENDING');
		stripe.letGo(0);

		expect((await first).status).toBe(201);
		expect(await readPayment(id)).toMatchObject({
			status: 'PENDING',
			stripeSessionId: 'cs_test_1',
		});
	});

	it('after an error of Stripe the next click works, with another key', async () => {
		const { id } = await saveBooking();
		createStripeSession.mockRejectedValueOnce(new Error('500'));

		const failed = await pay(id).expect(502);
		expect(failed.body.message).toBe(UNAVAILABLE);
		const before = await readPayment(id);
		expect(before).toMatchObject({ status: 'FAILED', expiresAt: null, stripeSessionId: null });

		await pay(id).expect(201);
		expect(await readPayment(id)).toMatchObject({ id: before.id, status: 'PENDING' });
		expect(new Set(keys()).size).toBe(2);
	});

	it('one click fails while the other still waits: the late page is closed', async () => {
		const { id, stripe, click: held } = await clickAndHold();
		createStripeSession.mockRejectedValueOnce(new Error('500'));
		await pay(id).expect(502);
		stripe.letGo(0);

		const { status, body } = await held;

		expect([status, body.message]).toEqual([409, TRY_AGAIN]);
		expect(closeStripeSession).toHaveBeenCalledWith('cs_test_1');
		expect(await readPayment(id)).toMatchObject({ status: 'FAILED', stripeSessionId: null });
	});

	it('a late answer does not replace the attempt of a newer click', async () => {
		const { id, stripe, late, newer, attempt } = await clickAgainAfterError();

		stripe.letGo(0);
		expect((await late).status).toBe(409);
		expect(stripePages.get('cs_test_1')?.status).toBe('expired');
		expect(await readPayment(id)).toEqual(attempt);

		stripe.letGo(2);
		expect((await newer).status).toBe(201);
		expect((await readPayment(id)).stripeSessionId).toBe('cs_test_2');
	});

	it('a late error does not touch the attempt of a newer click', async () => {
		const { id, stripe, late, newer, attempt } = await clickAgainAfterError();

		stripe.fail(0);
		expect((await late).status).toBe(502);
		expect(await readPayment(id)).toEqual(attempt);

		stripe.letGo(2);
		expect((await newer).status).toBe(201);
	});

	it('an error after the other click got the page leaves the page', async () => {
		const { id, stripe, click: first } = await clickAndHold();
		const second = now(pay(id));
		await stripe.arrived(2);
		stripe.letGo(0);
		expect((await first).status).toBe(201);
		const saved = await readPayment(id);
		stripe.fail(1);

		expect((await second).status).toBe(502);
		expect(await readPayment(id)).toEqual(saved);
	});

	it('a late twin does not close the page that the guest came back to', async () => {
		const { id, stripe, click: first } = await clickAndHold();
		const twin = now(pay(id));
		await stripe.arrived(2);
		stripe.letGo(0);
		const { body } = await first;
		await pay(id).expect(201);
		stripe.letGo(1);

		const answer = await twin;

		expect([answer.status, answer.body.sessionUrl]).toEqual([201, body.sessionUrl]);
		expect(answer.body).not.toHaveProperty('booking');
		expect(closeStripeSession).not.toHaveBeenCalled();
		expect((await readPayment(id)).stripeSessionId).toBe('cs_test_1');
	});

	it.each<[number, boolean]>([
		[30.5, false],
		[32, true],
	])('an end time in %d minutes is used again: %s', async (minutes, isUsedAgain) => {
		const expiresAt = new Date(Date.now() + minutes * MINUTE);
		const { id } = await saveBooking({ expiresAt });

		await pay(id).expect(201);

		expect(Number((await readPayment(id)).expiresAt) === Number(expiresAt)).toBe(isUsedAgain);
	});

	it.each<PaymentStatus>(['FAILED', 'CANCELED'])(
		'a new try after %s asks for the total of the booking',
		async (status) => {
			const { id } = await saveBooking({ status, amount: 80 });

			await pay(id).expect(201);

			expect(Number((await readPayment(id)).amount)).toBe(400);
			const [params] = createStripeSession.mock.calls[0];
			expect(params.line_items[0].price_data.unit_amount).toBe(40_000);
		},
	);
});

describe('A page that was opened before (e2e)', () => {
	it.each<[string, PaymentStatus, Date | null]>([
		['waiting', 'PENDING', new Date()],
		['without an end time, from the old API', 'PENDING', null],
		['whose payment was canceled', 'CANCELED', null],
		['whose payment failed', 'FAILED', null],
	])('%s: the open one is given again', async (_name, status, expiresAt) => {
		const stripeSessionId = saveStripePage('cs_old', 'open');
		const { id } = await saveBooking({ status, stripeSessionId, expiresAt });

		const { body } = await pay(id).expect(201);

		expect(body.sessionUrl).toBe('https://checkout.stripe.com/c/pay/cs_old');
		const payment = await readPayment(id);
		expect(payment).toMatchObject({ status: 'PENDING', stripeSessionId });
		expect(Number(payment.expiresAt) / 1000).toBe(stripePages.get('cs_old')?.expires_at);
		expect(createStripeSession).not.toHaveBeenCalled();
	});

	it('closed: a new page, the same payment', async () => {
		const stripeSessionId = saveStripePage('cs_old', 'expired');
		const { id } = await saveBooking({ stripeSessionId });
		const before = await readPayment(id);

		await pay(id).expect(201);

		const payment = await readPayment(id);
		expect(payment.id).toBe(before.id);
		expect(payment.stripeSessionId).toBe('cs_test_2');
	});

	it('closed long before its end time: a new page with another key', async () => {
		const { id } = await saveBooking();
		await pay(id).expect(201);
		const before = await readPayment(id);
		expect(Number(before.expiresAt) - Date.now()).toBeGreaterThan(31 * MINUTE);
		await closeStripeSession(before.stripeSessionId);

		const { body } = await pay(id).expect(201);

		expect(new Set(keys()).size).toBe(2);
		const { stripeSessionId } = await readPayment(id);
		expect(stripePages.get(stripeSessionId ?? '')?.status).toBe('open');
		expect(body.sessionUrl).toBe(stripePages.get(stripeSessionId ?? '')?.url);
	});

	it('closed, two clicks at once: one new page', async () => {
		const { id } = await saveBooking({ stripeSessionId: saveStripePage('cs_old', 'expired') });
		const stripe = holdStripe();
		const clicks = [now(pay(id)), now(pay(id))];
		await stripe.arrived(2);
		stripe.letGo(0);
		stripe.letGo(1);

		const answers = await Promise.all(clicks);

		expect(answers.map(({ status }) => status)).toEqual([201, 201]);
		expect(new Set(answers.map(({ body }) => body.sessionUrl)).size).toBe(1);
		expect(new Set(keys()).size).toBe(1);
	});

	it('closed, and the other click got a new page meanwhile: that page stays', async () => {
		const { id } = await saveBooking({ stripeSessionId: saveStripePage('cs_old', 'expired') });
		readStripeSession.mockImplementationOnce(async () => {
			await pay(id).expect(201);
			return stripePages.get('cs_old');
		});

		const { body } = await pay(id).expect(409);

		expect(body.message).toBe(TRY_AGAIN);
		expect(createStripeSession).toHaveBeenCalledTimes(1);
		const { stripeSessionId } = await readPayment(id);
		expect(stripePages.get(stripeSessionId ?? '')?.status).toBe('open');
	});

	it('paid, but the event never came: the money is recorded', async () => {
		const stripeSessionId = saveStripePage('cs_old', 'complete');
		const { id } = await saveBooking({ stripeSessionId });

		const { body } = await pay(id).expect(409);

		expect(body.message).toBe('This booking is already paid');
		const booking = await prisma.booking.findUniqueOrThrow({
			where: { id },
			include: { payment: true },
		});
		expect(booking).toMatchObject({ status: 'CONFIRMED', payment: { status: 'PAID' } });
	});

	it('Stripe is silent: nothing changes and no second page is opened', async () => {
		const { id } = await saveBooking({ stripeSessionId: saveStripePage('cs_old', 'open') });
		const before = await readPayment(id);
		readStripeSession.mockRejectedValueOnce(new Error('timeout'));

		const { body } = await pay(id).expect(502);

		expect(body.message).toBe(UNAVAILABLE);
		expect(await readPayment(id)).toEqual(before);
		expect(createStripeSession).not.toHaveBeenCalled();
	});

	it.each<[string, Prisma.BookingUpdateInput, number]>([
		['the booking was canceled', { status: 'CANCELED' }, 400],
		['the money came', { payment: { update: { status: 'PAID' } } }, 409],
	])('%s while Stripe was asked about it: nothing is overwritten', async (_name, data, status) => {
		const { id } = await saveBooking({ stripeSessionId: saveStripePage('cs_old', 'open') });
		const page = stripePages.get('cs_old');
		let before: Payment | undefined;
		readStripeSession.mockImplementationOnce(async () => {
			await prisma.booking.update({ where: { id }, data });
			before = await readPayment(id);
			return page;
		});

		await pay(id).expect(status);

		expect(await readPayment(id)).toEqual(before);
	});

	it('replaced while Stripe was asked about it: the new one stays', async () => {
		const { id } = await saveBooking({ stripeSessionId: saveStripePage('cs_old', 'open') });
		readStripeSession.mockImplementationOnce(async () => {
			await prisma.payment.update({
				where: { bookingId: id },
				data: { stripeSessionId: saveStripePage('cs_new', 'open') },
			});
			return stripePages.get('cs_old');
		});

		const { body } = await pay(id).expect(409);

		expect(body.message).toBe(TRY_AGAIN);
		expect(await readPayment(id)).toMatchObject({
			stripeSessionId: 'cs_new',
			sessionUrl: null,
			expiresAt: null,
		});
	});
});

describe('Payment and cancel at once (e2e)', () => {
	it('canceled while the page is being opened: the page is closed', async () => {
		const { id, stripe, click } = await clickAndHold();
		await cancel(id).expect(200);
		stripe.letGo(0);

		const { status, body } = await click;

		expect([status, body.message]).toEqual([409, TRY_AGAIN]);
		expect(stripePages.get('cs_test_1')?.status).toBe('expired');
		expect((await readPayment(id)).stripeSessionId).toBeNull();
	});

	it('only the payment is canceled while the page is being opened: the next click works', async () => {
		const { id, stripe, click } = await clickAndHold();
		await prisma.payment.update({ where: { bookingId: id }, data: { status: 'CANCELED' } });
		stripe.letGo(0);
		expect((await click).status).toBe(409);

		const next = now(pay(id));
		await stripe.arrived(2);
		stripe.letGo(1);

		expect((await next).status).toBe(201);
		expect(new Set(keys()).size).toBe(2);
		expect((await readPayment(id)).stripeSessionId).toBe('cs_test_2');
	});

	it('canceled first: no page is asked for', async () => {
		const { id } = await saveBooking();
		expect(await inOrder(prisma, 'bookings', id, [() => cancel(id), () => pay(id)])).toEqual([
			200, 400,
		]);
		expect(createStripeSession).not.toHaveBeenCalled();
	});

	it('Stripe fails for a payment that was canceled meanwhile: it stays canceled', async () => {
		const { id, stripe, click } = await clickAndHold();
		await prisma.payment.update({ where: { bookingId: id }, data: { status: 'CANCELED' } });
		stripe.fail(0);

		expect((await click).status).toBe(502);
		expect(await readPayment(id)).toMatchObject({ status: 'CANCELED', expiresAt: null });
	});
});

describe('Who may pay (e2e)', () => {
	it.each<[string, Partial<Prisma.PaymentUncheckedCreateInput> | undefined, number, string]>([
		['paid', { status: 'PAID' }, 30, 'This booking is already paid'],
		['refunded', { status: 'REFUNDED' }, 30, 'The payment for this booking was refunded'],
		['a stay that ends today', undefined, -2, 'Cannot pay for a stay that is over'],
	])('%s: 409', async (_name, payment, checkIn, message) => {
		const { id } = await saveBooking(payment, checkIn);
		const { body } = await pay(id).expect(409);
		expect(body.message).toBe(message);
		expect(createStripeSession).not.toHaveBeenCalled();
	});

	it('a guest who is already inside can still pay', async () => {
		const { id } = await saveBooking(undefined, -1);
		await pay(id).expect(201);
	});
});
