import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Prisma, Role, User } from '@prisma/client';
import Stripe from 'stripe';
import { AppModule } from '../src/app.module';
import { APP_OPTIONS, configureApp } from '../src/configure-app';
import { PaymentsService } from '../src/payments/payments.service';
import { PrismaService } from '../src/prisma/prisma.service';

/** Replaces the only Stripe request that the app makes. */
export const createStripeSession = jest.fn();

export async function startTestApp(): Promise<NestExpressApplication> {
	const testingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
	const app = testingModule.createNestApplication<NestExpressApplication>(APP_OPTIONS);
	configureApp(app);

	// No other Stripe method exists here, so a new call fails the test and never reaches Stripe.
	// The check of the webhook signature is the real one: it works without the network.
	app.get(PaymentsService)['stripe'] = {
		checkout: { sessions: { create: createStripeSession } },
		webhooks: Stripe.webhooks,
	} as unknown as Stripe;

	// One open port for all requests: parallel requests would each try to open their own
	await app.listen(0, '127.0.0.1');
	return app;
}

/**
 * Accommodations, bookings and payments belong to a user and are deleted together with them.
 * The date of the last restore of the demo is not, so it is cleared here.
 */
export async function clearDatabase(app: NestExpressApplication): Promise<void> {
	const prisma = app.get(PrismaService);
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
