import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import {
	AccommodationStatus,
	BookingStatus,
	DemoKind,
	PaymentStatus,
	PrismaClient,
	Role,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { CURRENCY, stayTotal } from '../src/common/money';
import { assertLocalDatabase } from './local-database';
import { seedListings } from './seed-listings';

const connectionString = process.env['DATABASE_URL'];
if (!connectionString) {
	throw new Error('DATABASE_URL is not set');
}
assertLocalDatabase(connectionString);

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const SALT_ROUNDS = 10;

async function createUsers() {
	const hashedPassword = await bcrypt.hash('password123', SALT_ROUNDS);

	const admin = await prisma.user.create({
		data: {
			email: 'admin@booking.com',
			password: hashedPassword,
			firstName: 'Admin',
			lastName: 'User',
			role: Role.MANAGER,
			isDemo: true,
		},
	});

	const customer = await prisma.user.create({
		data: {
			email: 'john.doe@booking.com',
			password: hashedPassword,
			firstName: 'John',
			lastName: 'Doe',
			role: Role.CUSTOMER,
			isDemo: true,
		},
	});

	const customer2 = await prisma.user.create({
		data: {
			email: 'jane.smith@booking.com',
			password: hashedPassword,
			firstName: 'Jane',
			lastName: 'Smith',
			role: Role.CUSTOMER,
			isDemo: true,
		},
	});

	console.log(`Users: ${admin.email} (MANAGER), ${customer.email}, ${customer2.email}`);

	return { admin, customer, customer2 };
}

async function createAccommodations(adminId: number) {
	for (const acc of seedListings) {
		await prisma.accommodation.create({
			data: {
				...acc,
				status: AccommodationStatus.PERMITTED,
				userId: adminId,
				demoKind: DemoKind.SEED,
			},
		});
	}

	console.log(`Accommodations: ${seedListings.length} created (all PERMITTED)`);
}

async function createBookings(customerId: number, customer2Id: number) {
	const allAccommodations = await prisma.accommodation.findMany({ orderBy: { id: 'asc' } });

	if (allAccommodations.length < 12) {
		console.log('Not enough accommodations for bookings, skipping...');
		return;
	}

	const bookings = [
		{
			accommodationId: allAccommodations[0]!.id,
			userId: customerId,
			checkInDate: new Date('2026-04-10'),
			checkOutDate: new Date('2026-04-15'),
			guests: 3,
		},
		{
			accommodationId: allAccommodations[1]!.id,
			userId: customerId,
			checkInDate: new Date('2026-05-01'),
			checkOutDate: new Date('2026-05-05'),
			guests: 2,
		},
		{
			accommodationId: allAccommodations[7]!.id,
			userId: customer2Id,
			checkInDate: new Date('2026-04-20'),
			checkOutDate: new Date('2026-04-25'),
			guests: 2,
		},
		{
			accommodationId: allAccommodations[12]!.id,
			userId: customer2Id,
			checkInDate: new Date('2026-06-01'),
			checkOutDate: new Date('2026-06-08'),
			guests: 2,
		},
		{
			accommodationId: allAccommodations[16]!.id,
			userId: customerId,
			checkInDate: new Date('2026-12-20'),
			checkOutDate: new Date('2026-12-27'),
			guests: 5,
		},
		{
			accommodationId: allAccommodations[3]!.id,
			userId: customer2Id,
			checkInDate: new Date('2026-07-10'),
			checkOutDate: new Date('2026-07-14'),
			guests: 2,
		},
		{
			accommodationId: allAccommodations[9]!.id,
			userId: customerId,
			checkInDate: new Date('2026-08-01'),
			checkOutDate: new Date('2026-08-10'),
			guests: 2,
		},
	];

	for (const booking of bookings) {
		const accommodation = allAccommodations.find((a) => a.id === booking.accommodationId);
		if (!accommodation) continue;

		const totalPrice = stayTotal(
			booking.checkInDate,
			booking.checkOutDate,
			accommodation.dailyRate,
		);

		const created = await prisma.booking.create({
			data: { ...booking, totalPrice, status: BookingStatus.COMPLETED },
		});

		await prisma.payment.create({
			data: {
				bookingId: created.id,
				amount: totalPrice,
				currency: CURRENCY,
				status: PaymentStatus.PAID,
			},
		});
	}

	console.log(`Bookings: ${bookings.length} created with payments`);
}

async function main() {
	console.log('Seeding database...');

	// ── Clean existing data ──
	await prisma.payment.deleteMany();
	await prisma.booking.deleteMany();
	await prisma.accommodation.deleteMany();
	await prisma.user.deleteMany();
	// The practice rows are gone too: the next demo sign-in has to bring them back
	await prisma.demoRestore.updateMany({ data: { restoredOn: null } });
	console.log('Cleaned existing data');

	const { admin, customer, customer2 } = await createUsers();
	await createAccommodations(admin.id);
	await createBookings(customer.id, customer2.id);

	console.log('Seed completed!');
}

main()
	.catch((e) => {
		console.error('Seed failed:', e);
		process.exit(1);
	})
	.finally(() => {
		prisma.$disconnect();
	});
