import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { assertTestDatabase } from '../prisma/local-database';

/** Its own database: the other tests need theirs with all migrations. */
const OLD_DATABASE = 'heartland_old_rows_test';
const EXACT_MONEY = '20261229120000_exact_money_and_days';
const BOOKING_RULES = '20261229150000_booking_rules_in_database';
const STRIPE_PAGES = '20261230100000_stripe_pages';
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

describe('Booking rules in the database, on rows of the previous version', () => {
	const migrate = async () => {
		await old.query(readMigration(EXACT_MONEY));
		await old.query(readMigration(BOOKING_RULES));
	};
	const readRows = async () => {
		const { rows } = await old.query(
			`SELECT b.*, p.amount, p.status AS "paymentStatus"
				FROM bookings b LEFT JOIN payments p ON p."bookingId" = b.id ORDER BY b.id`,
		);
		return rows;
	};

	it('changes no rows: neighbours, canceled ones and stays with old amounts pass', async () => {
		await saveBooking(1, 'CONFIRMED', '2027-03-01', '2027-03-04');
		await savePayment(1, 'PAID', 60);
		await saveBooking(2, 'PENDING', '2027-03-04', '2027-03-06');
		await saveBooking(3, 'CANCELED', '2027-03-01', '2027-03-06');
		await savePayment(3, 'CANCELED', 80);
		await saveBooking(4, 'PENDING', '2027-03-01', '2027-03-04', 2);
		await old.query(readMigration(EXACT_MONEY));
		const before = await readRows();

		await old.query(readMigration(BOOKING_RULES));

		expect(before).toHaveLength(4);
		expect(await readRows()).toEqual(before);
		await expect(old.query('DELETE FROM bookings WHERE id = 1')).rejects.toThrow(
			'payments_bookingId_fkey',
		);
	});

	it.each<[string, () => Promise<unknown>, string]>([
		[
			'an overlap',
			async () => {
				await saveBooking(1, 'PENDING', '2027-03-01', '2027-03-04');
				await saveBooking(2, 'CONFIRMED', '2027-03-03', '2027-03-06');
			},
			'bookings_no_overlap',
		],
		[
			'a booking without nights',
			() => saveBooking(1, 'CANCELED', '2027-03-01 10:00', '2027-03-01 18:00'),
			'bookings_dates_check',
		],
		[
			'a payment of zero',
			async () => {
				await saveBooking(1, 'PENDING', '2027-03-01', '2027-03-04');
				await savePayment(1, 'CANCELED', 0);
			},
			'payments_amount_check',
		],
		[
			'a price of zero',
			() => old.query('UPDATE accommodations SET "dailyRate" = 0 WHERE id = 2'),
			'accommodations_dailyRate_check',
		],
	])('%s stops it, and it leaves nothing behind', async (_name, spoil, constraint) => {
		await spoil();

		await expect(migrate()).rejects.toThrow(constraint);

		const { rows } = await old.query(
			`SELECT conname FROM pg_constraint
				WHERE conname ~ '_check$|_no_overlap$' AND connamespace = 'public'::regnamespace`,
		);
		expect(rows).toEqual([]);
		const { rows: extensions } = await old.query(
			`SELECT 1 FROM pg_extension WHERE extname = 'btree_gist'`,
		);
		expect(extensions).toEqual([]);
	});
});

describe('Stripe pages, on rows of the previous version', () => {
	beforeEach(async () => {
		await old.query(readMigration(EXACT_MONEY));
		await old.query(readMigration(BOOKING_RULES));
		for (const id of [1, 2, 3]) {
			await saveBooking(id, 'PENDING', `2027-03-0${id}`, `2027-03-0${id + 1}`);
		}
		await savePayment(1, 'PENDING', 60);
		await savePayment(2, 'PENDING', 60);
		await savePayment(3, 'PAID', 60);
	});
	const savePages = (...pages: [number, string][]) =>
		Promise.all(
			pages.map(([bookingId, page]) =>
				old.query(
					`UPDATE payments SET "stripeSessionId" = $2, "updatedAt" = '2026-12-29 10:00+00' WHERE "bookingId" = $1`,
					[bookingId, page],
				),
			),
		);

	it('a waiting page gets the 24 hours that Stripe gives it, the others get no end', async () => {
		await savePages([2, 'cs_open'], [3, 'cs_paid']);

		await old.query(readMigration(STRIPE_PAGES));

		const { rows } = await old.query(
			'SELECT "bookingId", "expiresAt" FROM payments ORDER BY "bookingId"',
		);
		expect(rows).toEqual([
			{ bookingId: 1, expiresAt: null },
			{ bookingId: 2, expiresAt: new Date('2026-12-30T10:00:00Z') },
			{ bookingId: 3, expiresAt: null },
		]);
	});

	it('one page for two payments stops it', async () => {
		await savePages([2, 'cs_same'], [3, 'cs_same']);
		await expect(old.query(readMigration(STRIPE_PAGES))).rejects.toThrow(
			'payments_stripeSessionId_key',
		);
	});
});
