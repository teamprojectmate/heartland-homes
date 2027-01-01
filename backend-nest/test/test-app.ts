import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, type ThrottlerStorageService } from '@nestjs/throttler';
import type { Prisma, Role, User } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { ACCESS_TOKEN_TYPE } from '../src/auth/auth.constants';
import { SessionsService } from '../src/auth/sessions.service';
import { addDays, kyivDay } from '../src/common/calendar';
import { APP_OPTIONS, configureApp } from '../src/configure-app';
import { StripeGateway } from '../src/payments/stripe-gateway.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { fakeStripe } from './fake-stripe';

const startedApps: NestExpressApplication[] = [];

// For the limits all tests are one visitor. The hook works in every file that imports this one
beforeEach(() => {
	for (const app of startedApps) {
		app.get<ThrottlerStorageService>(ThrottlerStorage).onApplicationShutdown();
	}
});

export async function startTestApp(): Promise<NestExpressApplication> {
	const testingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
	const app = testingModule.createNestApplication<NestExpressApplication>(APP_OPTIONS);
	configureApp(app);

	Object.assign(app.get(StripeGateway), { stripe: fakeStripe });

	// One open port for all requests: parallel requests would each try to open their own
	await app.listen(0, '127.0.0.1');
	startedApps.push(app);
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

const sessionIds = new Map<number, number>();

/** The person is signed in at once: `authHeader` gives the token. */
export async function createUser(
	app: NestExpressApplication,
	email: string,
	role: Role = 'CUSTOMER',
): Promise<User> {
	const user = await app.get(PrismaService).user.create({
		data: { email, role, password: 'not-a-real-hash', firstName: 'Test', lastName: 'User' },
	});
	const { id } = await app.get(SessionsService).open(user.id);
	sessionIds.set(user.id, id);
	return user;
}

/** Signs the token without the sign-in request, because the number of those is limited. */
export function authHeader(
	app: NestExpressApplication,
	user: User,
	options?: JwtSignOptions,
): string {
	const payload = { sub: user.id, sid: sessionIds.get(user.id), tokenType: ACCESS_TOKEN_TYPE };
	return `Bearer ${app.get(JwtService).sign(payload, options)}`;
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

/** Only the clock: the server and the database need real timers. Ends with `jest.useRealTimers()`. */
export const setClock = (now: string): void => {
	jest.useFakeTimers({
		now: new Date(now),
		doNotFake: [
			'hrtime',
			'nextTick',
			'performance',
			'queueMicrotask',
			'setImmediate',
			'clearImmediate',
			'setInterval',
			'clearInterval',
			'setTimeout',
			'clearTimeout',
		],
	});
};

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

/** An error of Prisma with this value in its text. */
export function errorOfQuery(prisma: PrismaService, value: string): Promise<Error> {
	return prisma.$queryRaw`SELECT ${value}::int`.then(
		() => new Error('The query did not fail'),
		(error: Error) => error,
	);
}
