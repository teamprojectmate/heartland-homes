import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import Stripe from 'stripe';
import { CURRENCY, toKopiykas } from '../common/money';
import { siteAddresses } from '../config/site-addresses';

const TIMEOUT_MS = 10_000;
const MS_PER_SECOND = 1000;
const CONFLICT = 409;
const MAX_REFUNDS = 100;
const ALREADY_REFUNDED = 'charge_already_refunded';
const UNKNOWN = 'resource_missing';

export type StripePage = {
	id: string;
	url: string | null;
	state: 'open' | 'paid' | 'closed';
	expiresAt: Date;
	/** In kopiykas, as Stripe counts. */
	amount: number;
	currency: string;
	/** The name of the money in Stripe; empty until somebody pays. */
	paymentIntentId: string | null;
};

/** `failed`: the refund was made and the bank did not take it. */
export type RefundState = 'none' | 'pending' | 'succeeded' | 'failed';

export type PageOrder = {
	paymentId: number;
	bookingId: number;
	amount: Prisma.Decimal;
	expiresAt: Date;
	email: string;
	name: string;
	description: string;
};

/** For a request that somebody else waits for: shorter than usual, and without repeats. */
export type RequestLimits = Pick<Stripe.RequestOptions, 'timeout' | 'maxNetworkRetries'>;

/** The only file that talks to Stripe. Its errors go to the caller as they are. */
@Injectable()
export class StripeGateway {
	private readonly stripe: Stripe | null;

	constructor(private configService: ConfigService) {
		const key = this.configService.get<string>('STRIPE_SECRET_KEY');
		this.stripe = key?.startsWith('sk_')
			? new Stripe(key, { timeout: TIMEOUT_MS, maxNetworkRetries: 1 })
			: null;
	}

	get isConfigured(): boolean {
		return this.stripe !== null;
	}

	/** The same payment with the same end time always gets the same page, however often it is asked. */
	async openPage(order: PageOrder): Promise<StripePage> {
		const session = await this.client.checkout.sessions.create(
			{
				payment_method_types: ['card'],
				line_items: [
					{
						price_data: {
							currency: CURRENCY.toLowerCase(),
							product_data: { name: order.name, description: order.description },
							unit_amount: toKopiykas(order.amount),
						},
						quantity: 1,
					},
				],
				mode: 'payment',
				// The guest pays the sum that our pages show, not its value in another currency
				adaptive_pricing: { enabled: false },
				customer_email: order.email,
				expires_at: Math.floor(order.expiresAt.getTime() / MS_PER_SECOND),
				success_url: `${this.siteUrl}/payment-success?bookingId=${order.bookingId}`,
				cancel_url: `${this.siteUrl}/payment-cancel?bookingId=${order.bookingId}`,
				metadata: { paymentId: String(order.paymentId), bookingId: String(order.bookingId) },
			},
			{ idempotencyKey: `payment-${order.paymentId}-${order.expiresAt.getTime()}` },
		);
		return toPage(session);
	}

	async readPage(id: string, limits: RequestLimits = {}): Promise<StripePage> {
		return toPage(await this.client.checkout.sessions.retrieve(id, limits));
	}

	/** Stripe refuses to close a page that is already paid or closed: then says which of the two. */
	async closePage(id: string): Promise<StripePage> {
		try {
			return toPage(await this.client.checkout.sessions.expire(id));
		} catch (error: unknown) {
			if (error instanceof Stripe.errors.StripeInvalidRequestError) {
				return this.readPage(id);
			}
			throw error;
		}
	}

	async readRefund(paymentIntentId: string, paid: number): Promise<RefundState> {
		const { data } = await this.client.refunds.list({
			payment_intent: paymentIntentId,
			limit: MAX_REFUNDS,
		});
		return refundState(data, paid);
	}

	/** Gives back all that is left. Two requests at once are safe: Stripe refuses the second one. */
	async makeRefund(paymentIntentId: string): Promise<void> {
		try {
			await this.client.refunds.create({ payment_intent: paymentIntentId });
		} catch (error: unknown) {
			if (!(error instanceof Stripe.errors.StripeError && error.code === ALREADY_REFUNDED)) {
				throw error;
			}
		}
	}

	/** Throws when Stripe did not sign these bytes. */
	readEvent(payload: Buffer, signature: string, secret: string): Stripe.Event {
		return this.client.webhooks.constructEvent(payload, signature, secret);
	}

	private get client(): Stripe {
		if (!this.stripe) {
			throw new Error('Stripe is not configured');
		}
		return this.stripe;
	}

	private get siteUrl(): string {
		const addresses = this.configService.get<string>('FRONTEND_URL') ?? 'http://localhost:5173';
		return siteAddresses(addresses)[0] ?? addresses;
	}
}

/** Another request with the same key still runs, so its page may appear any moment. */
export const isStillRunning = (error: unknown): boolean =>
	error instanceof Stripe.errors.StripeError && error.statusCode === CONFLICT;

/** This account never had it, for example because the keys were changed. */
export const isUnknown = (error: unknown): boolean =>
	error instanceof Stripe.errors.StripeError && error.code === UNKNOWN;

function toPage(session: Stripe.Checkout.Session): StripePage {
	const { payment_status, status, payment_intent } = session;
	const unpaid = status === 'expired' ? 'closed' : 'open';
	return {
		id: session.id,
		url: session.url,
		state: payment_status === 'paid' ? 'paid' : unpaid,
		expiresAt: new Date(session.expires_at * MS_PER_SECOND),
		amount: session.amount_total ?? 0,
		currency: (session.currency ?? '').toUpperCase(),
		paymentIntentId: typeof payment_intent === 'string' ? payment_intent : null,
	};
}

/** A part of the money that was returned by hand is not a refund yet. */
export function refundState(
	refunds: Pick<Stripe.Refund, 'status' | 'amount'>[],
	paid: number,
): RefundState {
	if (refunds.length === 0) {
		return 'none';
	}
	const sumOf = (statuses: string[]): number =>
		refunds
			.filter(({ status }) => statuses.includes(status ?? ''))
			.reduce((sum, { amount }) => sum + amount, 0);

	if (sumOf(['succeeded']) >= paid) {
		return 'succeeded';
	}
	if (sumOf(['succeeded', 'pending', 'requires_action']) >= paid) {
		return 'pending';
	}
	return refunds.some(({ status }) => status === 'failed') ? 'failed' : 'none';
}
