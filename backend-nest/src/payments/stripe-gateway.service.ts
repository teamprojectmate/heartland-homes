import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import Stripe from 'stripe';
import { CURRENCY, toKopiykas } from '../common/money';

const TIMEOUT_MS = 10_000;
const MS_PER_SECOND = 1000;
const CONFLICT = 409;

export type StripePage = {
	id: string;
	url: string | null;
	state: 'open' | 'paid' | 'closed';
	expiresAt: Date;
};

export type PageOrder = {
	paymentId: number;
	bookingId: number;
	amount: Prisma.Decimal;
	expiresAt: Date;
	email: string;
	name: string;
	description: string;
};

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

	async readPage(id: string): Promise<StripePage> {
		return toPage(await this.client.checkout.sessions.retrieve(id));
	}

	async closePage(id: string): Promise<void> {
		await this.client.checkout.sessions.expire(id);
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
		return addresses.split(',')[0] ?? addresses;
	}
}

/** Another request with the same key still runs, so its page may appear any moment. */
export const isStillRunning = (error: unknown): boolean =>
	error instanceof Stripe.errors.StripeError && error.statusCode === CONFLICT;

function toPage(session: Stripe.Checkout.Session): StripePage {
	const { id, url, status, payment_status, expires_at } = session;
	const expiresAt = new Date(expires_at * MS_PER_SECOND);
	if (payment_status === 'paid') {
		return { id, url, state: 'paid', expiresAt };
	}
	return { id, url, state: status === 'expired' ? 'closed' : 'open', expiresAt };
}
