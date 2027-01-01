import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { assertTestDatabase } from '../prisma/local-database';
import { seedListings } from '../prisma/seed-listings';
import { PRACTICE_LISTING } from '../src/demo/practice-rows';

/** Its own database: the other tests need theirs with all migrations. */
const OLD_DATABASE = 'heartland_old_rows_test';
const EXACT_MONEY = '20261229120000_exact_money_and_days';
const BOOKING_RULES = '20261229150000_booking_rules_in_database';
const STRIPE_PAGES = '20261230100000_stripe_pages';
const REQUIRED_TOTAL = '20261230150000_required_total_and_demo_history';
const FREE_DEMO_DATES = '20261230200000_free_unpaid_demo_dates';
const GUESTS = '20261231150000_guests_of_a_listing';
const BOOKING_GUESTS = '20261231180000_guests_of_a_booking';
const PHOTOS = '20261231210000_photos_and_descriptions';
const DROP_REFRESH_TOKEN = '20270101120000_drop_refresh_token';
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

describe('Required total and the history of the demo, on rows of the previous version', () => {
	const STAYS: [guest: number, listing: string, checkIn: string, checkOut: string][] = [
		[2, 'Cozy Apartment on Khreshchatyk', '2026-04-10', '2026-04-15'],
		[2, 'Royal Palace Hotel', '2026-05-01', '2026-05-05'],
		[3, 'Rynok Square Apartment', '2026-04-20', '2026-04-25'],
		[3, 'Seaside Villa in Arcadia', '2026-06-01', '2026-06-08'],
		[2, 'Bukovel Mountain Lodge', '2026-12-20', '2026-12-27'],
		[3, 'Podil Hostel', '2026-07-10', '2026-07-14'],
		[2, 'Grand Hotel Lviv', '2026-08-01', '2026-08-10'],
	];

	beforeEach(async () => {
		for (const name of [EXACT_MONEY, BOOKING_RULES, STRIPE_PAGES]) {
			await old.query(readMigration(name));
		}
	});
	const migrate = () => old.query(readMigration(REQUIRED_TOTAL));
	const readRows = async () => {
		const { rows } = await old.query(
			`SELECT b.id, b.status, p.status AS payment
				FROM bookings b LEFT JOIN payments p ON p."bookingId" = b.id ORDER BY b.id`,
		);
		return rows.map(({ id, status, payment }) => [id, status, payment]);
	};
	const saveSeed = async () => {
		await old.query(`
			INSERT INTO users (id, email, password, "firstName", "lastName", "updatedAt") VALUES
				(2, 'john.doe@booking.com', 'x', 'John', 'Doe', now()),
				(3, 'jane.smith@booking.com', 'x', 'Jane', 'Smith', now())`);
		for (const [index, [userId, name, checkIn, checkOut]] of STAYS.entries()) {
			const id = index + 11;
			await old.query(
				`INSERT INTO accommodations (id, name, type, city, "dailyRate", "userId", "demoKind", "updatedAt")
					VALUES ($1, $2, 'HOTEL', 'Kyiv', 100, 1, 'SEED', now())`,
				[id, name],
			);
			await saveBooking(id, 'PENDING', checkIn, checkOut, id);
			await old.query('UPDATE bookings SET "userId" = $2 WHERE id = $1', [id, userId]);
			await savePayment(id, 'PENDING', 60);
		}
	};

	it('fills an empty total, keeps the others and does not allow empty ones any more', async () => {
		await saveBooking(1, 'PENDING', '2027-01-01', '2027-01-04');
		await savePayment(1, 'PENDING', 60);
		await saveBooking(2, 'PENDING', '2027-02-01', '2027-02-04');
		await savePayment(2, 'FAILED', 80);
		await saveBooking(3, 'PENDING', '2027-03-01', '2027-03-04');
		await saveBooking(4, 'PENDING', '2027-04-01', '2027-04-04');
		await savePayment(4, 'PENDING', 60);
		await old.query('UPDATE bookings SET "totalPrice" = 70 WHERE id = 4');

		await migrate();

		const { rows } = await old.query('SELECT "totalPrice" FROM bookings ORDER BY id');
		expect(rows.map(({ totalPrice }) => totalPrice)).toEqual([
			'60.00',
			'599.97',
			'599.97',
			'70.00',
		]);
		await expect(saveBooking(5, 'PENDING', '2027-05-01', '2027-05-04')).rejects.toThrow(
			'null value in column "totalPrice"',
		);
	});

	it('the seven seeded stays are completed and paid, a visitor in the same place is not', async () => {
		await saveSeed();
		await saveBooking(30, 'PENDING', '2026-04-20', '2026-04-25', 11);
		await savePayment(30, 'PENDING', 60);

		await migrate();

		expect(await readRows()).toEqual([
			...STAYS.map((_, index) => [index + 11, 'COMPLETED', 'PAID']),
			[30, 'PENDING', 'PENDING'],
		]);
	});

	it.each([
		['canceled booking', `UPDATE bookings SET status = 'CANCELED' WHERE id = 11`],
		['confirmed booking', `UPDATE bookings SET status = 'CONFIRMED' WHERE id = 11`],
		['canceled payment', `UPDATE payments SET status = 'CANCELED' WHERE "bookingId" = 11`],
		['page', `UPDATE payments SET "stripeSessionId" = 'cs_1' WHERE "bookingId" = 11`],
		['address', `UPDATE payments SET "sessionUrl" = 'https://x' WHERE "bookingId" = 11`],
		['end time', `UPDATE payments SET "expiresAt" = now() WHERE "bookingId" = 11`],
		['listing of a visitor', `UPDATE accommodations SET "demoKind" = NULL WHERE id = 11`],
		['other days', `UPDATE bookings SET "checkOutDate" = '2026-04-16' WHERE id = 11`],
		['another guest', 'UPDATE bookings SET "userId" = 3 WHERE id = 11'],
	])('a seeded stay with a change is left alone: %s', async (_name, change) => {
		await saveSeed();
		await old.query(change);
		const [before] = await readRows();

		await migrate();

		const [after, ...others] = await readRows();
		expect(after).toEqual(before);
		expect(others.map(([, status]) => status)).toEqual(Array(6).fill('COMPLETED'));
	});
});

describe('Dates that unpaid demo bookings hold, on rows of the previous version', () => {
	const ROWS: [id: number, booking: string, payment: string | null, after: string][] = [
		[1, 'CONFIRMED', 'PENDING', 'PENDING'],
		[2, 'COMPLETED', 'PENDING', 'PENDING'],
		[3, 'COMPLETED', 'FAILED', 'PENDING'],
		[4, 'CONFIRMED', 'CANCELED', 'PENDING'],
		[5, 'CONFIRMED', 'PAID', 'CONFIRMED'],
		[6, 'COMPLETED', 'REFUNDED', 'COMPLETED'],
		[7, 'CONFIRMED', null, 'CONFIRMED'],
		[8, 'CANCELED', 'CANCELED', 'CANCELED'],
	];
	const waitForLock = async (waiting = 1) => {
		for (let attempt = 0; attempt < 100; attempt++) {
			const { rowCount } = await server.query(
				`SELECT 1 FROM pg_stat_activity WHERE datname = $1 AND wait_event_type = 'Lock'`,
				[OLD_DATABASE],
			);
			if (rowCount && rowCount >= waiting) {
				return;
			}
			await new Promise((resolve) => setTimeout(resolve, 20));
		}
		throw new Error('The migration does not wait');
	};
	const migrated = async () => {
		// Prisma sends every statement on its own too
		for (const statement of readMigration(FREE_DEMO_DATES).split(/;$/m)) {
			await old.query(statement);
		}
		const { rows } = await old.query('SELECT status FROM bookings ORDER BY id');
		return rows.map(({ status }) => status);
	};

	beforeEach(async () => {
		for (const name of [EXACT_MONEY, BOOKING_RULES, STRIPE_PAGES]) {
			await old.query(readMigration(name));
		}
		for (const [id, booking, payment] of ROWS) {
			await saveBooking(id, booking, `2027-0${id}-01`, `2027-0${id}-04`);
			if (payment) {
				await savePayment(id, payment, 60);
			}
		}
	});

	it('they wait for a payment again, the paid, canceled and free ones stay', async () => {
		await old.query('UPDATE users SET "isDemo" = true');
		expect(await migrated()).toEqual(ROWS.map(([, , , after]) => after));
	});

	it('a payment that comes during the migration keeps its booking confirmed', async () => {
		await old.query('UPDATE users SET "isDemo" = true');
		const paying = new Client({ connectionString: addressOf(OLD_DATABASE) });
		await paying.connect();
		try {
			await paying.query('BEGIN');
			await paying.query('SELECT id FROM bookings WHERE id = 1 FOR UPDATE');
			const migrating = migrated();
			await waitForLock();
			await paying.query(`UPDATE payments SET status = 'PAID' WHERE "bookingId" = 1`);
			await paying.query('COMMIT');
			expect((await migrating)[0]).toBe('CONFIRMED');
		} finally {
			await paying.end();
		}
	});

	it('a payment that stands in line behind the migration keeps its booking confirmed', async () => {
		await old.query('UPDATE users SET "isDemo" = true');
		const holding = new Client({ connectionString: addressOf(OLD_DATABASE) });
		const paying = new Client({ connectionString: addressOf(OLD_DATABASE) });
		await Promise.all([holding.connect(), paying.connect()]);
		try {
			const lock = 'SELECT id FROM bookings WHERE id = 1 FOR UPDATE';
			await holding.query('BEGIN');
			await holding.query(lock);
			const migrating = migrated();
			await waitForLock();
			await paying.query('BEGIN');
			const inLine = paying.query(lock);
			await waitForLock(2);
			await holding.query('COMMIT');
			await inLine;
			// Time for a migration without a transaction to read the payment too early
			await new Promise((resolve) => setTimeout(resolve, 200));
			await paying.query(`UPDATE payments SET status = 'PAID' WHERE "bookingId" = 1`);
			await paying.query(`UPDATE bookings SET status = 'CONFIRMED' WHERE id = 1`);
			await paying.query('COMMIT');
			await migrating;

			const { rows } = await old.query('SELECT status FROM bookings WHERE id = 1');
			expect(rows).toEqual([{ status: 'CONFIRMED' }]);
		} finally {
			await Promise.all([holding.end(), paying.end()]);
		}
	});

	it.each([
		['of a person', 'SELECT 1'],
		['for practice', 'UPDATE users SET "isDemo" = true; UPDATE bookings SET "isPractice" = true'],
	])('bookings %s are left alone', async (_name, change) => {
		await old.query(change);
		expect(await migrated()).toEqual(ROWS.map(([, booking]) => booking));
	});
});

describe('Guests of a listing, on rows of the previous version', () => {
	const save = (name: string, bedrooms: number | null, demoKind: string | null) =>
		old.query(
			`INSERT INTO accommodations (name, type, city, bedrooms, "demoKind", "dailyRate", "userId", "updatedAt")
				VALUES ($1, 'HOUSE', 'Kyiv', $2, $3::"DemoKind", 1, 1, now())`,
			[name, bedrooms, demoKind],
		);
	const guestsByName = async () => {
		await old.query(readMigration(GUESTS));
		const { rows } = await old.query('SELECT name, "maxGuests" FROM accommodations');
		return new Map(rows.map((row) => [row.name, row.maxGuests]));
	};

	beforeEach(() => old.query('DELETE FROM accommodations'));

	it('the listings of the demo get the same numbers as in a new seed', async () => {
		for (const { name, bedrooms } of seedListings) {
			await save(name, bedrooms, 'SEED');
		}
		await save(PRACTICE_LISTING.name, PRACTICE_LISTING.bedrooms, 'PRACTICE');

		const guests = await guestsByName();

		for (const { name, maxGuests } of [...seedListings, PRACTICE_LISTING]) {
			expect([name, guests.get(name)]).toEqual([name, maxGuests]);
		}
	});

	it('a listing of a person, or one without bedrooms, stays without a number', async () => {
		await save('Of a person', 3, null);
		await save('Not known', null, 'SEED');
		await save('No bedrooms', 0, 'SEED');

		const guests = await guestsByName();

		for (const name of ['Of a person', 'Not known', 'No bedrooms']) {
			expect(guests.get(name)).toBeNull();
		}
	});
});

it('old bookings stay without a number of guests, and are not changed', async () => {
	await saveBooking(1, 'PENDING', '2027-02-01', '2027-02-03');
	await saveBooking(2, 'CANCELED', '2027-02-01', '2027-02-03');
	const read = async () => (await old.query('SELECT * FROM bookings ORDER BY id')).rows;
	const before = await read();

	await old.query(readMigration(BOOKING_GUESTS));

	expect(await read()).toEqual(before.map((booking) => ({ ...booking, guests: null })));
});

it('old listings get an empty list of photos and no descriptions, and are not changed', async () => {
	const read = async () => (await old.query('SELECT * FROM accommodations ORDER BY id')).rows;
	const before = await read();
	expect(before).toHaveLength(2);

	await old.query(readMigration(PHOTOS));

	const added = { images: [], description: null, descriptionUk: null };
	expect(await read()).toEqual(before.map((listing) => ({ ...listing, ...added })));
});

it('people lose only the old refresh token', async () => {
	await old.query(`UPDATE users SET "refreshToken" = 'old'`);
	const read = async () => (await old.query('SELECT * FROM users ORDER BY id')).rows;
	const [{ refreshToken, ...person }, ...others] = await read();
	expect([refreshToken, others]).toEqual(['old', []]);

	await old.query(readMigration(DROP_REFRESH_TOKEN));

	expect(await read()).toEqual([person]);
});
