import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AccommodationStatus, Prisma, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	dayIn,
	startTestApp,
} from './test-app';

const LONG = {
	images: ['https://example.com/1.jpg', 'https://example.com/2.jpg'],
	description: 'A quiet flat',
	descriptionUk: 'Тиха квартира',
};
const COVER = 'https://example.com/cover.jpg';

describe('Photos and descriptions of a listing (e2e)', () => {
	let app: NestExpressApplication;
	let prisma: PrismaService;
	let owner: User;
	let guest: User;
	let manager: User;

	beforeAll(async () => {
		app = await startTestApp();
		prisma = app.get(PrismaService);
	});

	afterAll(async () => {
		await app.close();
	});

	beforeEach(async () => {
		await clearDatabase(app);
		owner = await createUser(app, 'owner@test.com');
		guest = await createUser(app, 'guest@test.com');
		manager = await createUser(app, 'manager@test.com', 'MANAGER');
	});

	const save = async (data: Partial<Prisma.AccommodationUncheckedCreateInput> = {}) =>
		(await createAccommodation(app, owner.id, { ...LONG, image: COVER, ...data })).id;
	const get = (path: string, viewer?: User) => {
		const call = request(app.getHttpServer()).get(path);
		return viewer ? call.set('Authorization', authHeader(app, viewer)) : call;
	};
	const change = (id: number, body: object, viewer = owner) =>
		request(app.getHttpServer())
			.put(`/accommodations/${id}`)
			.set('Authorization', authHeader(app, viewer))
			.send(body);
	const saved = (id: number) => prisma.accommodation.findUniqueOrThrow({ where: { id } });

	it('one listing has them, no list does', async () => {
		const id = await save();
		await prisma.booking.create({
			data: {
				accommodationId: id,
				userId: guest.id,
				checkInDate: new Date(dayIn(10)),
				checkOutDate: new Date(dayIn(13)),
				totalPrice: 600,
				status: 'CONFIRMED',
				payment: { create: { amount: 600, status: 'PAID' } },
			},
		});

		const { body } = await get(`/accommodations/${id}`).expect(200);
		expect(body).toMatchObject({ ...LONG, image: COVER });

		const lists: [string, User?][] = [
			['/accommodations'],
			['/accommodations/search'],
			[`/accommodations/search?checkIn=${dayIn(20)}&checkOut=${dayIn(22)}`],
			['/accommodations/me', owner],
			['/accommodations/me?page=0', owner],
			['/bookings', manager],
			['/bookings/my', guest],
			['/payments', manager],
			['/payments', guest],
		];
		for (const [path, viewer] of lists) {
			const { text } = await get(path, viewer).expect(200);
			expect([path, text.includes(COVER)]).toEqual([path, true]);
			for (const field of Object.keys(LONG)) {
				expect([path, field, text.includes(`"${field}"`)]).toEqual([path, field, false]);
			}
		}
	});

	it.each<AccommodationStatus>(['REQUIRES_VERIFICATION', 'REJECTED'])(
		'%s: a manager reads the description and all photos, a stranger gets 404',
		async (status) => {
			const id = await save({ status });
			const { body } = await get(`/accommodations/${id}`, manager).expect(200);
			expect(body).toMatchObject({ ...LONG, image: COVER, status });
			await get(`/accommodations/${id}`, guest).expect(404);
			await get(`/accommodations/${id}`).expect(404);
		},
	);

	it('are saved with a new listing and wait for a manager', async () => {
		const listing = { name: 'A', type: 'HOUSE', city: 'Kyiv', dailyRate: 1, amenities: ['WiFi'] };
		const create = (body: object) =>
			request(app.getHttpServer())
				.post('/accommodations')
				.set('Authorization', authHeader(app, owner))
				.send(body)
				.expect(201);

		const { body } = await create({ ...listing, ...LONG });
		expect(body).toMatchObject({ ...LONG, status: 'REQUIRES_VERIFICATION' });

		const { body: plain } = await create(listing);
		expect(plain).toMatchObject({ images: [], description: null, descriptionUk: null });
	});

	it.each(Object.entries(LONG))('a change of %s goes to a manager', async (field, value) => {
		const id = await save({ [field]: field === 'images' ? [] : null });
		await change(id, { [field]: value }).expect(200);
		expect(await saved(id)).toMatchObject({ ...LONG, status: 'REQUIRES_VERIFICATION' });
	});

	it('the form of today, which does not send them, keeps them', async () => {
		const id = await save();
		await change(id, { name: 'New name', image: COVER, amenities: ['WiFi'] }).expect(200);
		expect(await saved(id)).toMatchObject({ ...LONG, name: 'New name' });
	});

	it('an empty list and null remove them', async () => {
		const id = await save();
		const empty = { images: [], description: null, descriptionUk: null };
		await change(id, empty).expect(200);
		expect(await saved(id)).toMatchObject({ ...empty, image: COVER });
	});

	it.each([
		{ images: null },
		{ images: 'https://example.com/1.jpg' },
		{ images: [''] },
		{ images: [null] },
		{ images: [['https://example.com/1.jpg']] },
		{ images: ['http://example.com/1.jpg'] },
		{ images: ['javascript:alert(1)'] },
		{ images: ['https://example.com/1.jpg', 'https://example.com/1.jpg '] },
		{ images: Array.from({ length: 8 }, (_, index) => `https://example.com/${index}`) },
		{ images: ['https://example.com/\u0000'] },
		{ description: 'a'.repeat(1001) },
		{ descriptionUk: ['a'] },
		{ description: 'a\u0000' },
	])('%j is refused and nothing is changed', async (body) => {
		const id = await save();
		await change(id, body).expect(400);
		expect(await saved(id)).toMatchObject({ ...LONG, status: 'PERMITTED' });
	});

	it('half of an emoji is replaced, HTML stays a text', async () => {
		const id = await save();
		const html = '<img src=x onerror=alert(1)>';
		await change(id, {
			images: ['https://example.com/\ud83d'],
			description: 'a\ud83d',
			descriptionUk: html,
		}).expect(200);
		expect(await saved(id)).toMatchObject({
			images: ['https://example.com/\ufffd'],
			description: 'a\ufffd',
			descriptionUk: html,
		});
	});
});
