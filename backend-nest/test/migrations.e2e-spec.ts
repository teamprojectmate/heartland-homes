import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { assertTestDatabase } from '../prisma/local-database';

/** Its own database: the other tests need theirs with all migrations. */
const OLD_DATABASE = 'heartland_old_rows_test';
const EXACT_MONEY = '20261229120000_exact_money_and_days';
const MIGRATIONS = join(__dirname, '../prisma/migrations');

const addressOf = (database: string): string => {
	const address = new URL(process.env['DATABASE_URL'] ?? '');
	address.pathname = `/${database}`;
	assertTestDatabase(address.href);
	return address.href;
};
const readMigration = (name: string): string =>
	readFileSync(join(MIGRATIONS, name, 'migration.sql'), 'utf8');

let server: Client;
let old: Client;

beforeAll(async () => {
	server = new Client({ connectionString: process.env['DATABASE_URL'] });
	await server.connect();
});

afterAll(async () => {
	await server.query(`DROP DATABASE IF EXISTS ${OLD_DATABASE} WITH (FORCE)`);
	await server.end();
});

beforeEach(async () => {
	await server.query(`DROP DATABASE IF EXISTS ${OLD_DATABASE} WITH (FORCE)`);
	await server.query(`CREATE DATABASE ${OLD_DATABASE}`);
	old = new Client({ connectionString: addressOf(OLD_DATABASE) });
	await old.connect();
	// Render keeps the session in UTC; another zone must not move the days
	await old.query(`SET TIME ZONE 'America/New_York'`);

	const earlier = readdirSync(MIGRATIONS)
		.filter((name) => /^\d/.test(name) && name < EXACT_MONEY)
		.sort();
	for (const name of earlier) {
		await old.query(readMigration(name));
	}
	await old.query(`
		INSERT INTO users (id, email, password, "firstName", "lastName", "createdAt", "updatedAt")
			VALUES (1, 'guest@test.com', 'x', 'Test', 'Guest', '2026-12-01 10:00', '2026-12-01 10:00');
		INSERT INTO accommodations (id, name, type, city, "dailyRate", "userId", "updatedAt") VALUES
			(1, 'Exact', 'HOTEL', 'Kyiv', 199.99, 1, now()),
			(2, 'Third digit', 'HOTEL', 'Kyiv', 100.006, 1, now());`);
});

afterEach(async () => {
	await old.end();
});

const saveBooking = (id: number, status: string, checkIn: string, checkOut: string, listing = 1) =>
	old.query(
		`INSERT INTO bookings (id, "accommodationId", "userId", status, "checkInDate", "checkOutDate", "updatedAt")
			VALUES ($1, $2, 1, $3::"BookingStatus", $4::timestamp, $5::timestamp, now())`,
		[id, listing, status, checkIn, checkOut],
	);
const savePayment = (bookingId: number, status: string, amount: number) =>
	old.query(
		`INSERT INTO payments ("bookingId", status, amount, "updatedAt")
			VALUES ($1, $2::"PaymentStatus", $3, now())`,
		[bookingId, status, amount],
	);

describe('Exact money and days, on rows of the previous version', () => {
	it('keeps the amount that the guest saw, and counts the other totals from the price', async () => {
		const amounts = { PAID: 60, PENDING: 500.1, REFUNDED: 70, CANCELED: 80, FAILED: 90 };
		for (const [index, [status, amount]] of Object.entries(amounts).entries()) {
			await saveBooking(index + 1, 'PENDING', `2027-0${index + 1}-01`, `2027-0${index + 1}-04`);
			await savePayment(index + 1, status, amount);
		}
		await saveBooking(6, 'CONFIRMED', '2027-07-01', '2027-07-04');
		await saveBooking(7, 'PENDING', '2027-07-01', '2027-07-03', 2);

		await old.query(readMigration(EXACT_MONEY));

		const { rows } = await old.query(
			'SELECT b.id, b.status, "totalPrice", amount FROM bookings b LEFT JOIN payments p ON p."bookingId" = b.id ORDER BY b.id',
		);
		expect(rows).toEqual([
			{ id: 1, status: 'PENDING', totalPrice: '60.00', amount: '60.00' },
			{ id: 2, status: 'PENDING', totalPrice: '500.10', amount: '500.10' },
			{ id: 3, status: 'PENDING', totalPrice: '70.00', amount: '70.00' },
			{ id: 4, status: 'PENDING', totalPrice: '599.97', amount: '80.00' },
			{ id: 5, status: 'PENDING', totalPrice: '599.97', amount: '90.00' },
			{ id: 6, status: 'CONFIRMED', totalPrice: '599.97', amount: null },
			{ id: 7, status: 'PENDING', totalPrice: '200.02', amount: null },
		]);
	});

	it('keeps the calendar days', async () => {
		await saveBooking(1, 'PENDING', '2027-03-27 00:00', '2027-03-30 23:30');

		await old.query(readMigration(EXACT_MONEY));

		const { rows } = await old.query(
			`SELECT "checkInDate"::text, "checkOutDate"::text, "totalPrice" FROM bookings`,
		);
		expect(rows).toEqual([
			{ checkInDate: '2027-03-27', checkOutDate: '2027-03-30', totalPrice: '599.97' },
		]);
	});

	it.each(['users', 'accommodations', 'bookings', 'payments'])(
		'reads the saved moments of %s as UTC',
		async (table) => {
			await saveBooking(1, 'PENDING', '2027-03-27', '2027-03-30');
			await savePayment(1, 'PAID', 60);
			await old.query(
				`UPDATE ${table} SET "createdAt" = '2026-12-01 23:30', "updatedAt" = '2026-07-02 00:15'`,
			);

			await old.query(readMigration(EXACT_MONEY));

			const { rows } = await old.query(`SELECT "createdAt", "updatedAt" FROM ${table}`);
			expect(rows[0]).toEqual({
				createdAt: new Date('2026-12-01T23:30:00Z'),
				updatedAt: new Date('2026-07-02T00:15:00Z'),
			});
		},
	);
});
