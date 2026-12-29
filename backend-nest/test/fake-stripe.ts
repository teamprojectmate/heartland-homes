import type { NestExpressApplication } from '@nestjs/platform-express';
import Stripe from 'stripe';
import request from 'supertest';

/** Replace the only Stripe requests that the app makes. */
export const createStripeSession = jest.fn();
export const readStripeSession = jest.fn();
export const closeStripeSession = jest.fn();
export const listStripeRefunds = jest.fn();
export const createStripeRefund = jest.fn();

// No other Stripe method exists here, so a new call fails the test and never reaches Stripe.
// The check of the webhook signature is the real one: it works without the network.
export const fakeStripe = {
	checkout: {
		sessions: {
			create: createStripeSession,
			retrieve: readStripeSession,
			expire: closeStripeSession,
		},
	},
	refunds: { list: listStripeRefunds, create: createStripeRefund },
	webhooks: Stripe.webhooks,
};

type Session = Pick<
	Stripe.Checkout.Session,
	'id' | 'url' | 'status' | 'payment_status' | 'expires_at' | 'amount_total' | 'currency'
> & { payment_intent: string | null };
type Refund = Pick<Stripe.Refund, 'status' | 'amount'>;

/** The pages and the refunds that «Stripe» has now; a test may change them. */
export const stripePages = new Map<string, Session>();
export const stripeRefunds: Refund[] = [];

export const refusedByStripe = (message: string, code?: string) =>
	new Stripe.errors.StripeInvalidRequestError({
		type: 'invalid_request_error',
		message,
		code,
		statusCode: 400,
	});

const unknownToStripe = (id: string) =>
	new Stripe.errors.StripeInvalidRequestError({
		type: 'invalid_request_error',
		message: `No such checkout.session: ${id}`,
		code: 'resource_missing',
		statusCode: 404,
	});

/** Behaves like Stripe: a repeated key gives the same page, and only an open page can be closed. */
export function resetStripe(): void {
	const byKey = new Map<string, Session>();
	stripePages.clear();
	const read = (id: string): Session => {
		const page = stripePages.get(id);
		if (!page) throw unknownToStripe(id);
		return page;
	};
	createStripeSession
		.mockReset()
		.mockImplementation(async ({ expires_at, line_items }, { idempotencyKey }) => {
			const id = `cs_test_${stripePages.size + 1}`;
			const page: Session = byKey.get(idempotencyKey) ?? {
				id,
				url: `https://checkout.stripe.com/c/pay/${id}`,
				status: 'open',
				payment_status: 'unpaid',
				expires_at,
				amount_total: line_items[0].price_data.unit_amount,
				currency: line_items[0].price_data.currency,
				payment_intent: null,
			};
			byKey.set(idempotencyKey, page);
			stripePages.set(page.id, page);
			return page;
		});
	readStripeSession.mockReset().mockImplementation(async (id: string) => ({ ...read(id) }));
	closeStripeSession.mockReset().mockImplementation(async (id: string) => {
		const page = read(id);
		if (page.status !== 'open') throw refusedByStripe('Only open pages can be closed');
		return Object.assign(page, { status: 'expired', url: null });
	});
	resetRefunds();
}

/** One payment at a time is enough here. The answers are those of the real Stripe in test mode. */
function resetRefunds(): void {
	stripeRefunds.length = 0;
	listStripeRefunds.mockReset().mockImplementation(async () => ({ data: [...stripeRefunds] }));
	createStripeRefund.mockReset().mockImplementation(async ({ payment_intent }) => {
		const page = [...stripePages.values()].find((one) => one.payment_intent === payment_intent);
		if (!page) throw refusedByStripe(`No such payment_intent: ${payment_intent}`);
		if (stripeRefunds.some(({ status }) => status === 'failed')) {
			throw refusedByStripe('A previous attempt to refund charge to card failed');
		}
		const returned = stripeRefunds.reduce((sum, { amount }) => sum + amount, 0);
		const amount = (page.amount_total ?? 0) - returned;
		if (amount <= 0) {
			throw refusedByStripe('The charge has already been refunded', 'charge_already_refunded');
		}
		stripeRefunds.push({ status: 'succeeded', amount });
	});
}

/** A page that was opened before the test. */
export function saveStripePage(
	id: string,
	status: 'open' | 'expired' | 'complete',
	amount = 40_000,
	currency = 'uah',
): string {
	const isPaid = status === 'complete';
	stripePages.set(id, {
		id,
		url: status === 'open' ? `https://checkout.stripe.com/c/pay/${id}` : null,
		status,
		payment_status: isPaid ? 'paid' : 'unpaid',
		expires_at: Math.floor(Date.now() / 1000) + 600,
		amount_total: amount,
		currency,
		payment_intent: isPaid ? `pi_${id}` : null,
	});
	return id;
}

/** The guest pays on the page. */
export function payOnPage(id: string): void {
	const page = stripePages.get(id);
	if (page?.status !== 'open') throw new Error(`Nobody can pay on the page ${id}`);
	Object.assign(page, {
		status: 'complete',
		payment_status: 'paid',
		url: null,
		payment_intent: `pi_${id}`,
	});
}

/** An event signed with this secret. */
export function sendStripeEvent(
	app: NestExpressApplication,
	type: string,
	object: object,
	secret = 'whsec_fake',
): request.Test {
	const event = { id: 'evt_test', object: 'event', type, data: { object } };
	// Indented like the body that Stripe sends: the signature fits only these exact bytes
	const payload = JSON.stringify(event, null, 2);

	return request(app.getHttpServer())
		.post('/payments/webhook')
		.set('Content-Type', 'application/json')
		.set('Stripe-Signature', Stripe.webhooks.generateTestHeaderString({ payload, secret }))
		.send(payload);
}

/** What Stripe sends when the money is taken on this page. */
export const sendPaidEvent = (app: NestExpressApplication, pageId: string, secret?: string) =>
	sendStripeEvent(
		app,
		'checkout.session.completed',
		{ id: pageId, payment_status: 'paid' },
		secret,
	);

export const sendRefundEvent = (app: NestExpressApplication, type: string, pageId: string) =>
	sendStripeEvent(app, type, { id: 're_test', payment_intent: `pi_${pageId}` });
