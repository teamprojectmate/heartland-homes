import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Payment, PaymentStatus, Prisma, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	closeStripeSession,
	createStripeRefund,
	listStripeRefunds,
	payOnPage,
	readStripeSession,
	resetStripe,
	saveStripePage,
	sendPaidEvent,
	sendRefundEvent,
	stripePages,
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
const PAID = { status: 'PAID', stripeSessionId: PAGE } as const;

let app: NestExpressApplication;
let prisma: PrismaService;
let guest: User;
let manager: User;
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
	manager = await createUser(app, 'manager@test.com', 'MANAGER');
	listingId = (await createAccommodation(app, guest.id)).id;
});

const saveBooking = async (
	payment: Partial<Prisma.PaymentUncheckedCreateInput>,
	booking: Partial<Prisma.BookingUncheckedCreateInput> = {},
): Promise<number> => {
	const { id } = await prisma.booking.create({
		data: {
			accommodationId: listingId,
			userId: guest.id,
			status: 'CONFIRMED',
			checkInDate: new Date(dayIn(30)),
			checkOutDate: new Date(dayIn(32)),
			totalPrice: 400,
			payment: { create: { amount: 400, ...payment } },
			...booking,
		},
	});
	return id;
};
const savePaid = (booking?: Partial<Prisma.BookingUncheckedCreateInput>): Promise<number> => {
	saveStripePage(PAGE, 'complete');
	return saveBooking(PAID, booking);
};
const readPayment = (bookingId: number): Promise<Payment> =>
	prisma.payment.findUniqueOrThrow({ where: { bookingId } });
const cancel = (id: number, who = guest) =>
	request(app.getHttpServer())
		.put(`/bookings/${id}`)
		.set('Authorization', authHeader(app, who))
		.send({ status: 'CANCELED' });
const check = (bookingId: number) =>
	request(app.getHttpServer())
		.post('/payments/check')
		.set('Authorization', authHeader(app, guest))
		.send({ bookingId });
/** The next refund gets this state instead of `succeeded`. */
const nextRefund = (status: string) =>
	createStripeRefund.mockImplementationOnce(async () => {
		stripeRefunds.push({ status, amount: 40_000 });
	});
const refundBecomes = (status: string) => Object.assign(stripeRefunds[0] ?? {}, { status });

describe('Cancel of an unpaid booking (e2e)', () => {
	it('closes the open page and cancels the payment', async () => {
		saveStripePage(PAGE, 'open');
		const id = await saveBooking({ stripeSessionId: PAGE }, { status: 'PENDING' });

		const { body } = await cancel(id).expect(200);

		expect(body).toMatchObject({ status: 'CANCELED', payment: { status: 'CANCELED' } });
		expect(stripePages.get(PAGE)?.status).toBe('expired');
		expect(createStripeRefund).not.toHaveBeenCalled();
	});

	it('the page is paid at the same moment: the money is recorded and goes back', async () => {
		saveStripePage(PAGE, 'open');
		const id = await saveBooking({ stripeSessionId: PAGE }, { status: 'PENDING' });
		const close = closeStripeSession.getMockImplementation();
		closeStripeSession.mockImplementationOnce(async (page: string) => {
			payOnPage(page);
			return close?.(page);
		});

		const { body } = await cancel(id).expect(200);

		expect(body).toMatchObject({ status: 'CANCELED', payment: { status: 'REFUNDED' } });
		expect(stripeRefunds).toHaveLength(1);
	});

	it('Stripe is silent: canceled all the same, and the same request again closes the page', async () => {
		saveStripePage(PAGE, 'open');
		const id = await saveBooking({ stripeSessionId: PAGE }, { status: 'PENDING' });
		closeStripeSession.mockRejectedValueOnce(new Error('timeout'));

		await cancel(id).expect(200);
		expect(stripePages.get(PAGE)?.status).toBe('open');

		await cancel(id).expect(200);
		expect(stripePages.get(PAGE)?.status).toBe('expired');
		await cancel(id).expect(200);
	});

	it.each<PaymentStatus>(['FAILED', 'CANCELED', 'PENDING'])(
		'no page was opened, the payment is %s: Stripe is not asked',
		async (status) => {
			const id = await saveBooking({ status });
			await cancel(id).expect(200);
			expect((await readPayment(id)).status).toBe(status === 'FAILED' ? 'FAILED' : 'CANCELED');
			expect(closeStripeSession).not.toHaveBeenCalled();
		},
	);
});

describe('Cancel of a paid booking (e2e)', () => {
	it.each<[string, 'guest' | 'manager', number, number]>([
		['the guest, the day before check-in', 'guest', 1, 200],
		['the guest, on the day of check-in', 'guest', 0, 409],
		['a manager, on the day of check-in', 'manager', 0, 200],
	])('%s', async (_name, who, checkIn, status) => {
		const id = await savePaid({
			checkInDate: new Date(dayIn(checkIn)),
			checkOutDate: new Date(dayIn(checkIn + 2)),
		});

		const { body } = await cancel(id, who === 'guest' ? guest : manager).expect(status);

		const isCanceled = status === 200;
		expect((await readPayment(id)).status).toBe(isCanceled ? 'REFUNDED' : 'PAID');
		expect(stripeRefunds).toEqual(isCanceled ? [{ status: 'succeeded', amount: 40_000 }] : []);
		if (isCanceled) {
			expect(body).toMatchObject({ status: 'CANCELED', payment: { status: 'REFUNDED' } });
		}
	});

	it('a stranger gets 403, also when only the refund is left to do', async () => {
		const stranger = await createUser(app, 'stranger@test.com');
		await cancel(await savePaid(), stranger).expect(403);
		await prisma.booking.updateMany({ data: { status: 'CANCELED' } });
		const [booking] = await prisma.booking.findMany();
		await cancel(booking?.id ?? 0, stranger).expect(403);
		expect(createStripeRefund).not.toHaveBeenCalled();
	});

	it('the demo manager returns money only of a practice booking', async () => {
		await prisma.user.update({ where: { id: manager.id }, data: { isDemo: true } });
		const id = await savePaid();
		await cancel(id, manager).expect(409);
		expect(createStripeRefund).not.toHaveBeenCalled();

		await prisma.booking.update({ where: { id }, data: { isPractice: true } });
		await cancel(id, manager).expect(200);
		expect((await readPayment(id)).status).toBe('REFUNDED');
	});

	it('the refund did not go through: it waits, and the same request again makes it', async () => {
		const id = await savePaid();
		createStripeRefund.mockRejectedValueOnce(new Error('500'));

		const { body } = await cancel(id).expect(200);
		expect(body).toMatchObject({
			status: 'CANCELED',
			payment: { status: 'PAID', refundFailedAt: null },
		});

		await cancel(id).expect(200);
		expect((await readPayment(id)).status).toBe('REFUNDED');
		expect(stripeRefunds).toHaveLength(1);
	});

	it('two cancels at once: one refund', async () => {
		const id = await savePaid();
		const answers = await Promise.all([cancel(id), cancel(id)]);
		expect(answers.map(({ status }) => status)).toEqual([200, 200]);
		expect((await readPayment(id)).status).toBe('REFUNDED');
		expect(stripeRefunds).toHaveLength(1);
	});

	it('another request made the refund a moment ago: Stripe refuses ours, the answer is right', async () => {
		// Not through a cancel: that one answers 200 also when Stripe fails
		const id = await savePaid({ status: 'CANCELED' });
		listStripeRefunds.mockImplementationOnce(async () => {
			stripeRefunds.push({ status: 'pending', amount: 40_000 });
			return { data: [] };
		});
		const { body } = await check(id).expect(200);
		expect(createStripeRefund).toHaveBeenCalledTimes(1);
		expect(body).toMatchObject({ status: 'PAID', refundFailedAt: null });
	});

	it('a part was returned by hand before: the rest goes back', async () => {
		const id = await savePaid();
		stripeRefunds.push({ status: 'succeeded', amount: 10_000 });
		await cancel(id).expect(200);
		expect(stripeRefunds[1]?.amount).toBe(30_000);
		expect((await readPayment(id)).status).toBe('REFUNDED');
	});

	it('Stripe does not know the page any more: the money still waits for its refund', async () => {
		const id = await saveBooking(
			{ ...PAID, expiresAt: new Date('2026-01-01') },
			{ status: 'CANCELED', createdAt: new Date('2026-01-01') },
		);
		const before = await readPayment(id);

		await cancel(id).expect(200);
		await check(id).expect(502);
		await request(app.getHttpServer())
			.get('/bookings/my')
			.set('Authorization', authHeader(app, guest))
			.expect(200);

		expect(await readPayment(id)).toEqual(before);
		expect(before).toMatchObject({ status: 'PAID', refundFailedAt: null });
	});

	it('a paid row without a page: canceled, nothing to ask Stripe about', async () => {
		const id = await saveBooking({ status: 'PAID' });
		await cancel(id).expect(200);
		expect((await readPayment(id)).status).toBe('PAID');
		expect(readStripeSession).not.toHaveBeenCalled();
	});
});

describe('A refund that is not done at once (e2e)', () => {
	it('on its way: paid until Stripe says that it is done', async () => {
		const id = await savePaid();
		nextRefund('pending');
		const { body } = await cancel(id).expect(200);
		expect(body.payment.status).toBe('PAID');

		await cancel(id).expect(200);
		await check(id).expect(200);
		await sendRefundEvent(app, 'refund.created', PAGE).expect(201);
		expect((await readPayment(id)).status).toBe('PAID');
		expect(createStripeRefund).toHaveBeenCalledTimes(1);

		refundBecomes('succeeded');
		await sendRefundEvent(app, 'refund.updated', PAGE).expect(201);
		expect((await readPayment(id)).status).toBe('REFUNDED');
	});

	it('the event got lost: a question of the guest finds that it is done', async () => {
		const id = await savePaid();
		nextRefund('pending');
		await cancel(id).expect(200);
		refundBecomes('succeeded');
		const { body } = await check(id).expect(200);
		expect(body.status).toBe('REFUNDED');
	});

	it('fails later: it is never made again', async () => {
		const id = await savePaid();
		await cancel(id).expect(200);
		refundBecomes('failed');

		await sendRefundEvent(app, 'refund.failed', PAGE).expect(201);

		const failed = await readPayment(id);
		expect(failed.status).toBe('PAID');
		expect(failed.refundFailedAt).toBeInstanceOf(Date);

		readStripeSession.mockClear();
		listStripeRefunds.mockClear();
		const { body } = await cancel(id).expect(200);
		expect(body.payment.refundFailedAt).toBe(failed.refundFailedAt?.toISOString());
		await check(id).expect(200);
		expect(readStripeSession).not.toHaveBeenCalled();
		await sendPaidEvent(app, PAGE).expect(201);
		expect(listStripeRefunds).not.toHaveBeenCalled();
		// Events come in any order: this one was sent before the refund failed
		await sendRefundEvent(app, 'refund.created', PAGE).expect(201);
		expect(createStripeRefund).toHaveBeenCalledTimes(1);
		const { status, refundFailedAt } = await readPayment(id);
		expect([status, refundFailedAt]).toEqual(['PAID', failed.refundFailedAt]);
	});

	it('fails at once', async () => {
		const id = await savePaid();
		nextRefund('failed');
		const { body } = await cancel(id).expect(200);
		expect(body.payment).toMatchObject({ status: 'PAID', refundFailedAt: expect.any(String) });
	});

	it('Stripe is silent about a refund event: 502, so that it comes again', async () => {
		const id = await savePaid();
		await cancel(id).expect(200);
		refundBecomes('failed');
		listStripeRefunds.mockRejectedValueOnce(new Error('timeout'));
		await sendRefundEvent(app, 'refund.failed', PAGE).expect(502);
		expect((await readPayment(id)).status).toBe('REFUNDED');
	});
});

describe('A refund by hand in the dashboard (e2e)', () => {
	const saveKnown = async (status: 'CONFIRMED' | 'CANCELED', refundFailedAt?: Date) => {
		saveStripePage(PAGE, 'complete');
		return saveBooking(
			{ ...PAID, stripePaymentIntentId: `pi_${PAGE}`, refundFailedAt },
			{ status },
		);
	};

	it.each<[string, Date | undefined]>([
		['waiting for a refund', undefined],
		['whose refund failed', new Date()],
	])('a canceled booking %s: seen', async (_name, refundFailedAt) => {
		const id = await saveKnown('CANCELED', refundFailedAt);
		stripeRefunds.push({ status: 'succeeded', amount: 40_000 });
		await sendRefundEvent(app, 'refund.created', PAGE).expect(201);
		expect(await readPayment(id)).toMatchObject({ status: 'REFUNDED', refundFailedAt: null });
	});

	it.each<[string, 'CONFIRMED' | 'CANCELED', number]>([
		['a part of the money', 'CANCELED', 10_000],
		['an active booking', 'CONFIRMED', 40_000],
	])('%s: only written to the log', async (_name, status, amount) => {
		const id = await saveKnown(status);
		const before = await readPayment(id);
		stripeRefunds.push({ status: 'succeeded', amount });
		await sendRefundEvent(app, 'refund.created', PAGE).expect(201);
		expect(await readPayment(id)).toEqual(before);
		expect(createStripeRefund).not.toHaveBeenCalled();
	});
});
