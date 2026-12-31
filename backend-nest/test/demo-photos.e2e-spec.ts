import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Prisma } from '@prisma/client';
import { Client } from 'pg';
import { seedListings } from '../prisma/seed-listings';
import { PRACTICE_LISTING } from '../src/demo/practice-rows';
import { PrismaService } from '../src/prisma/prisma.service';
import { clearDatabase, createUser, expectWaiting, startTestApp } from './test-app';

const MIGRATION = readFileSync(
	join(__dirname, '../prisma/migrations/20261231230000_demo_photos_and_descriptions/migration.sql'),
	'utf8',
);
const unsplash = (photo: string): string => `https://images.unsplash.com/photo-${photo}?w=800`;
const wikimedia = (path: string): string =>
	`https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}`;

/** Written here by hand and not read from the seed: a wrong character in an address is a broken photo. */
const COVERS: Record<string, { old: string; now: string }> = {
	'Royal Palace Hotel': {
		old: unsplash('1566073771259-6a8506099945'),
		now: `${unsplash('1672055290450-0fbc026c5b21')}&h=533&fit=crop&crop=focalpoint&fp-x=.5&fp-y=.40`,
	},
	'Family House in Obolon': {
		old: unsplash('1564013799919-ab600027ffc6'),
		now: wikimedia(
			'7/76/Stone_house_with_dormers_and_a_flower_garden_on_the_%C3%8Ele_d%27Orl%C3%A9ans.jpg/960px-Stone_house_with_dormers_and_a_flower_garden_on_the_%C3%8Ele_d%27Orl%C3%A9ans.jpg',
		),
	},
	'Pechersk Penthouse': {
		old: unsplash('1600596542815-ffad4c1539a9'),
		now: wikimedia('1/17/Dakterras_Amsterdam.jpg/960px-Dakterras_Amsterdam.jpg'),
	},
	'Grand Hotel Lviv': {
		old: unsplash('1551882547-ff40c63fe5fa'),
		now: wikimedia(
			'c/cd/H%C3%B4tel_de_ville_de_Strasbourg_en_octobre_2013.jpg/960px-H%C3%B4tel_de_ville_de_Strasbourg_en_octobre_2013.jpg',
		),
	},
	'Lanzheron Beach Hostel': {
		old: unsplash('1596394516093-501ba68a0ba6'),
		now: wikimedia(
			'e/e1/Iceland-hotel-bedroom-hostel_%2824244295651%29.jpg/960px-Iceland-hotel-bedroom-hostel_%2824244295651%29.jpg',
		),
	},
	'Ski Lift Hotel': {
		old: unsplash('1520250497591-112f2f40a3f4'),
		now: unsplash('1546593064-053d21199be1'),
	},
	'Freedom Square Apartment': {
		old: unsplash('1600566753190-17f0baa2a6c3'),
		now: wikimedia(
			'b/b1/Cat_with_window_in_wooster_%28Unsplash%29.jpg/960px-Cat_with_window_in_wooster_%28Unsplash%29.jpg',
		),
	},
};
const LODGE = { name: 'Bukovel Mountain Lodge', nameUk: 'Гірський шале в Буковелі' };
const NEW_AMENITIES = ['Shelter', 'Generator'];

type Listing = Omit<Prisma.AccommodationUncheckedCreateInput, 'userId' | 'amenities'> & {
	amenities: string[];
};
const NEW_SEED: Listing[] = [
	...seedListings.map((listing) => ({ ...listing, demoKind: 'SEED' as const })),
	{ ...PRACTICE_LISTING, demoKind: 'PRACTICE' },
];
/** As the seed of the previous version saved it. */
const previous = (listing: Listing): Listing => ({
	...listing,
	nameUk: listing.name === LODGE.name ? LODGE.nameUk : listing.nameUk,
	image: COVERS[listing.name]?.old ?? listing.image,
	amenities: listing.amenities.filter((name) => !NEW_AMENITIES.includes(name)),
	description: null,
	descriptionUk: null,
	images: [],
});

let app: NestExpressApplication;
let prisma: PrismaService;
let userId: number;

beforeAll(async () => {
	app = await startTestApp();
	prisma = app.get(PrismaService);
});

afterAll(async () => {
	await app.close();
});

beforeEach(async () => {
	await clearDatabase(app);
	userId = (await createUser(app, 'admin@booking.com', 'MANAGER')).id;
});

const save = (listing: Listing) => prisma.accommodation.create({ data: { ...listing, userId } });
const read = () => prisma.accommodation.findMany({ orderBy: { id: 'asc' } });
const migrate = async (): Promise<void> => {
	const client = new Client({ connectionString: process.env['DATABASE_URL'] });
	await client.connect();
	try {
		await client.query(MIGRATION);
	} finally {
		await client.end();
	}
};

describe('Photos and descriptions of the demo, on rows of the previous version (e2e)', () => {
	it('the rows become the same as in a new seed, and a second run changes nothing', async () => {
		for (const listing of NEW_SEED) await save(previous(listing));

		await migrate();

		const first = await read();
		expect(first).toHaveLength(24);
		for (const [index, listing] of NEW_SEED.entries()) {
			const { dailyRate, ...rest } = listing;
			expect(first[index]).toMatchObject(rest);
			expect(Number(first[index]?.dailyRate)).toBe(dailyRate);
		}

		await migrate();
		expect(await read()).toEqual(first);
	});

	it('a new seed is not changed', async () => {
		for (const listing of NEW_SEED) await save(listing);
		const saved = await read();

		await migrate();

		expect(await read()).toEqual(saved);
	});

	it('a listing of a person with the same name is not changed', async () => {
		for (const listing of NEW_SEED) await save({ ...previous(listing), demoKind: null });
		const saved = await read();

		await migrate();

		expect(await read()).toEqual(saved);
	});

	it.each(Object.entries(COVERS))('%s: the old cover becomes the new one', async (name, cover) => {
		const { id } = await save({
			name,
			type: 'HOTEL',
			city: 'Kyiv',
			dailyRate: 1,
			amenities: [],
			image: cover.old,
			demoKind: 'SEED',
		});

		await migrate();
		const once = await prisma.accommodation.findUniqueOrThrow({ where: { id } });
		await migrate();
		const twice = await prisma.accommodation.findUniqueOrThrow({ where: { id } });

		expect(once.image).toBe(cover.now);
		expect(twice).toEqual(once);
	});

	it('what somebody has already set stays', async () => {
		const set = {
			nameUk: 'Інша назва',
			image: 'https://example.com/cover.jpg',
			images: ['https://example.com/one.jpg'],
			description: 'Another text',
			descriptionUk: 'Інший текст',
		};
		for (const listing of NEW_SEED) await save({ ...previous(listing), ...set });

		await migrate();

		const listings = await read();
		expect(listings).toHaveLength(24);
		for (const listing of listings) expect(listing).toMatchObject(set);
	});

	// Otherwise the deploy fails, and the server does not start until the database is repaired by hand
	it('does not block the daily restore of the demo, which locks the same rows in another order', async () => {
		for (const listing of NEW_SEED) await save(previous(listing));
		const restore = new Client({ connectionString: process.env['DATABASE_URL'] });
		await restore.connect();
		try {
			await restore.query('BEGIN');
			await restore.query(
				`UPDATE accommodations SET status = 'PERMITTED' WHERE "demoKind" = 'PRACTICE'`,
			);
			const migrating = migrate();
			migrating.catch(() => undefined);
			await expectWaiting(prisma, 1);
			await restore.query(
				`SELECT id FROM accommodations WHERE "demoKind" = 'SEED' ORDER BY id FOR UPDATE`,
			);
			await restore.query('COMMIT');
			await migrating;
		} finally {
			await restore.end();
		}

		const listings = await read();
		expect(listings).toHaveLength(24);
		expect(listings.every(({ images }) => images.length === 4)).toBe(true);
	});

	it('an empty text is filled, an amenity that is there is not added again', async () => {
		const palace = NEW_SEED.find(({ name }) => name === 'Royal Palace Hotel');
		if (!palace) throw new Error('No such listing in the seed');
		await save({
			...previous(palace),
			description: '',
			descriptionUk: '',
			amenities: ['Generator', 'WiFi'],
		});

		await migrate();

		const [listing] = await read();
		expect(listing?.description).toBe(palace.description);
		expect(listing?.descriptionUk).toBe(palace.descriptionUk);
		expect(listing?.amenities).toEqual(['Generator', 'WiFi', 'Shelter']);
	});
});
