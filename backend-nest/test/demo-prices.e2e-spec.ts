import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Prisma, User } from '@prisma/client';
import { seedListings } from '../prisma/seed-listings';
import { PrismaService } from '../src/prisma/prisma.service';
import { clearDatabase, createAccommodation, createUser, startTestApp } from './test-app';

const migration = readFileSync(
	join(__dirname, '../prisma/migrations/20261228180000_set_believable_demo_prices/migration.sql'),
	'utf8',
);
const prices = [...migration.matchAll(/^\t\t\('([^']+)', (\d+), (\d+)\)/gm)].map(
	([, name = '', oldRate, newRate]) => ({
		name,
		oldRate: Number(oldRate),
		newRate: Number(newRate),
	}),
);

let app: NestExpressApplication;
let prisma: PrismaService;
let admin: User;
let visitor: User;
let seededGuests: User[];

beforeAll(async () => {
	app = await startTestApp();
	prisma = app.get(PrismaService);
});

afterAll(async () => {
	await app.close();
});

beforeEach(async () => {
	await clearDatabase(app);
	admin = await createUser(app, 'admin@booking.com', 'MANAGER');
	visitor = await createUser(app, 'visitor@test.com');
	seededGuests = [
		await createUser(app, 'john.doe@booking.com'),
		await createUser(app, 'jane.smith@booking.com'),
	];
});

describe('The migration of the demo prices (e2e)', () => {
	const [first, second] = prices;
	const fourNights = { checkInDate: '2099-06-01T00:00:00Z', checkOutDate: '2099-06-05T00:00:00Z' };
	if (!first || !second) throw new Error('No price list in the migration');

	const migrate = () => prisma.$executeRawUnsafe(migration);
	const amountOf = async (id: number) =>
		(await prisma.payment.findUniqueOrThrow({ where: { id } })).amount;

	const createPayment = async (
		accommodationId: number,
		amount: number,
		data: Partial<Prisma.PaymentUncheckedCreateInput> = {},
		{ userId = seededGuests[0]?.id ?? 0, stay = fourNights } = {},
	) => {
		const booking = await prisma.booking.create({
			data: { accommodationId, userId, ...stay },
		});
		return prisma.payment.create({ data: { bookingId: booking.id, amount, ...data } });
	};

	it('gives every seeded listing the price that the seed has now', async () => {
		for (const { name, oldRate } of prices) {
			await createAccommodation(app, admin.id, { name, dailyRate: oldRate });
		}
		await migrate();

		const listings = await prisma.accommodation.findMany({
			select: { name: true, dailyRate: true },
		});
		const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
		expect(listings.sort(byName)).toEqual(
			seedListings.map(({ name, dailyRate }) => ({ name, dailyRate })).sort(byName),
		);
	});

	it('leaves other listings and their payments as they are', async () => {
		const { name, oldRate } = first;
		const listings = [
			await createAccommodation(app, visitor.id, { name, dailyRate: oldRate }),
			await createAccommodation(app, admin.id, { name, dailyRate: oldRate + 1 }),
			await createAccommodation(app, admin.id, { name, dailyRate: second.oldRate }),
			await createAccommodation(app, admin.id, { name: 'Added later', dailyRate: oldRate }),
		];
		for (const { id } of listings) await createPayment(id, 4 * oldRate);
		const readAll = () =>
			Promise.all([
				prisma.accommodation.findMany({ orderBy: { id: 'asc' } }),
				prisma.payment.findMany({ orderBy: { id: 'asc' } }),
			]);
		const before = await readAll();

		await migrate();
		expect(await readAll()).toEqual(before);
	});

	it('changes only the unpaid payments of seeded guests with the old amount and no Stripe page', async () => {
		const { name, oldRate, newRate } = first;
		const { id } = await createAccommodation(app, admin.id, { name, dailyRate: oldRate });
		const oldAmount = 4 * oldRate;
		const unpaid: [number, number][] = [];
		for (const { id: userId } of seededGuests) {
			unpaid.push([(await createPayment(id, oldAmount, {}, { userId })).id, 4 * newRate]);
		}
		// Counted as in the app: a part of a day is a whole night
		const stay = { checkInDate: '2099-07-01T12:00:00Z', checkOutDate: '2099-07-03T18:00:00Z' };
		unpaid.push([(await createPayment(id, 3 * oldRate, {}, { stay })).id, 3 * newRate]);
		const others = [
			await createPayment(id, oldAmount, {}, { userId: visitor.id }),
			await createPayment(id, oldAmount + 1),
			await createPayment(id, oldAmount, { stripeSessionId: 'cs_test_1' }),
			await createPayment(id, oldAmount, { sessionUrl: 'https://checkout.stripe.com/1' }),
			await createPayment(id, oldAmount, { status: 'PAID' }),
			await createPayment(id, oldAmount, { status: 'FAILED' }),
			await createPayment(id, oldAmount, { status: 'CANCELED' }),
			await createPayment(id, oldAmount, { status: 'REFUNDED' }),
		];

		await migrate();
		for (const [paymentId, amount] of unpaid) expect(await amountOf(paymentId)).toBe(amount);
		for (const payment of others) expect(await amountOf(payment.id)).toBe(payment.amount);
	});
});
