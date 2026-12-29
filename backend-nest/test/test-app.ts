import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Prisma, Role, User } from '@prisma/client';
import Stripe from 'stripe';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { addDays, kyivDay } from '../src/common/calendar';
import { APP_OPTIONS, configureApp } from '../src/configure-app';
import { StripeGateway } from '../src/payments/stripe-gateway.service';
import { PrismaService } from '../src/prisma/prisma.service';

/** Replace the only Stripe requests that the app makes. */
export const createStripeSession = jest.fn();
export const readStripeSession = jest.fn();
export const closeStripeSession = jest.fn();

type Session = Pick<
	Stripe.Checkout.Session,
	'id' | 'url' | 'status' | 'payment_status' | 'expires_at'
>;
/** The pages that «Stripe» has now; a test may change them. */
export const stripePages = new Map<string, Session>();

/** Behaves like Stripe: a repeated key gives the same page, and only an open page can be closed. */
export function resetStripe(): void {
	const byKey = new Map<string, Session>();
	stripePages.clear();
	const read = (id: string): Session => {
		const page = stripePages.get(id);
		if (!page) throw new Error(`No such checkout.session: ${id}`);
		return page;
	};
	createStripeSession.mockReset().mockImplementation(async ({ expires_at }, { idempotencyKey }) => {
		const id = `cs_test_${stripePages.size + 1}`;
		const page: Session = byKey.get(idempotencyKey) ?? {
			id,
			url: `https://checkout.stripe.com/c/pay/${id}`,
			status: 'open',
			payment_status: 'unpaid',
			expires_at,
		};
		byKey.set(idempotencyKey, page);
		stripePages.set(page.id, page);
		return page;
	});
	readStripeSession.mockReset().mockImplementation(async (id: string) => read(id));
	closeStripeSession.mockReset().mockImplementation(async (id: string) => {
		const page = read(id);
		if (page.status !== 'open') throw new Error('Only open pages can be closed');
		return Object.assign(page, { status: 'expired', url: null });
	});
}

export async function startTestApp(): Promise<NestExpressApplication> {
	const testingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
	const app = testingModule.createNestApplication<NestExpressApplication>(APP_OPTIONS);
	configureApp(app);

	// No other Stripe method exists here, so a new call fails the test and never reaches Stripe.
	// The check of the webhook signature is the real one: it works without the network.
	const stripe = {
		checkout: {
			sessions: {
				create: createStripeSession,
				retrieve: readStripeSession,
				expire: closeStripeSession,
			},
		},
		webhooks: Stripe.webhooks,
	};
	Object.assign(app.get(StripeGateway), { stripe });

	// One open port for all requests: parallel requests would each try to open their own
	await app.listen(0, '127.0.0.1');
	return app;
}

/**
 * Accommodations and bookings belong to a user and are deleted together with them; payments are not.
 * The date of the last restore of the demo is not, so it is cleared here.
 */
export async function clearDatabase(app: NestExpressApplication): Promise<void> {
	const prisma = app.get(PrismaService);
	await prisma.payment.deleteMany();
	await prisma.user.deleteMany();
	await prisma.demoRestore.updateMany({ data: { restoredOn: null } });
}

export function createUser(
	app: NestExpressApplication,
	email: string,
	role: Role = 'CUSTOMER',
): Promise<User> {
	return app.get(PrismaService).user.create({
		data: { email, role, password: 'not-a-real-hash', firstName: 'Test', lastName: 'User' },
	});
}

/** Signs the token without the sign-in request, because the number of those is limited. */
export function authHeader(app: NestExpressApplication, user: User): string {
	const token = app.get(JwtService).sign({ sub: user.id, email: user.email, role: user.role });
	return `Bearer ${token}`;
}

export function createAccommodation(
	app: NestExpressApplication,
	userId: number,
	data: Partial<Prisma.AccommodationUncheckedCreateInput> = {},
) {
	return app.get(PrismaService).accommodation.create({
		data: {
			name: 'Test Hotel',
			type: 'HOTEL',
			status: 'PERMITTED',
			city: 'Kyiv',
			dailyRate: 200,
			userId,
			...data,
		},
	});
}

/** A day counted from today in Kyiv, as the API counts it: `YYYY-MM-DD`. */
export const dayIn = (days: number): string =>
	addDays(kyivDay(new Date()), days).toISOString().slice(0, 10);

/** Waits until so many requests to this database stand in line for a lock. */
export async function expectWaiting(prisma: PrismaService, expected: number): Promise<void> {
	for (let attempt = 0; attempt < 100; attempt++) {
		const [row] = await prisma.$queryRaw<{ count: number }[]>`
			SELECT count(*)::int AS count FROM pg_stat_activity
			WHERE datname = current_database() AND wait_event_type = 'Lock'`;
		if (row && row.count >= expected) return;
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
	throw new Error(`Fewer than ${expected} requests wait for a lock`);
}

/** Holds the row until both requests wait for it, so they always pass in this order. */
export async function inOrder(
	prisma: PrismaService,
	table: 'accommodations' | 'bookings',
	id: number,
	requests: [() => request.Test, () => request.Test],
): Promise<number[]> {
	const answers: Promise<number>[] = [];
	await prisma.$transaction(async (tx) => {
		await tx.$queryRawUnsafe(`SELECT id FROM ${table} WHERE id = $1 FOR UPDATE`, id);
		for (const send of requests) {
			answers.push((async () => (await send()).status)());
			await expectWaiting(prisma, answers.length);
		}
	});
	return Promise.all(answers);
}

/** What Stripe sends when the money is taken, signed with this secret. */
export function sendPaidEvent(
	app: NestExpressApplication,
	paymentId: number,
	secret = 'whsec_fake',
): request.Test {
	const event = {
		id: 'evt_test',
		object: 'event',
		type: 'checkout.session.completed',
		data: {
			object: {
				id: 'cs_test',
				payment_status: 'paid',
				metadata: { paymentId: String(paymentId) },
			},
		},
	};
	// Indented like the body that Stripe sends: the signature fits only these exact bytes
	const payload = JSON.stringify(event, null, 2);

	return request(app.getHttpServer())
		.post('/payments/webhook')
		.set('Content-Type', 'application/json')
		.set('Stripe-Signature', Stripe.webhooks.generateTestHeaderString({ payload, secret }))
		.send(payload);
}
