import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AccommodationStatus, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	startTestApp,
} from './test-app';

const HIDDEN_STATUSES: AccommodationStatus[] = ['REQUIRES_VERIFICATION', 'REJECTED'];

describe('Who sees a listing that is not approved (e2e)', () => {
	let app: NestExpressApplication;
	let people: Record<'owner' | 'stranger' | 'manager', User>;
	let hiddenIds: number[];
	let approvedId: number;

	beforeAll(async () => {
		app = await startTestApp();
	});

	afterAll(async () => {
		await app.close();
	});

	beforeEach(async () => {
		await clearDatabase(app);
		people = {
			owner: await createUser(app, 'owner@test.com'),
			stranger: await createUser(app, 'stranger@test.com'),
			manager: await createUser(app, 'manager@test.com', 'MANAGER'),
		};
		approvedId = (await createAccommodation(app, people.owner.id)).id;
		hiddenIds = [];
		for (const status of HIDDEN_STATUSES) {
			hiddenIds.push((await createAccommodation(app, people.owner.id, { status })).id);
		}
	});

	type Viewer = keyof typeof people | 'guest';

	const get = (path: string, viewer: Viewer) => {
		const call = request(app.getHttpServer()).get(path);
		return viewer === 'guest' ? call : call.set('Authorization', authHeader(app, people[viewer]));
	};

	const listedIds = async (path: string, viewer: Viewer) => {
		const { body } = await get(path, viewer).expect(200);
		const ids = body.content.map(({ id }: { id: number }) => id).sort();
		expect(body.totalElements).toBe(ids.length);
		return ids;
	};

	describe.each<[Viewer, boolean]>([
		['guest', false],
		['stranger', false],
		['owner', true],
		['manager', true],
	])('%s', (viewer, seesHidden) => {
		it.each(['/accommodations', '/accommodations/search'])('%s', async (path) => {
			const expected = seesHidden ? [approvedId, ...hiddenIds].sort() : [approvedId];
			expect(await listedIds(path, viewer)).toEqual(expected);
		});

		it.each(HIDDEN_STATUSES)('a search for the status %s', async (status) => {
			const ids = await listedIds(`/accommodations/search?status=${status}`, viewer);
			expect(ids).toHaveLength(seesHidden ? 1 : 0);
		});

		it('direct links and booked dates', async () => {
			for (const path of ['', '/booked-dates']) {
				await get(`/accommodations/${approvedId}${path}`, viewer).expect(200);
				for (const id of hiddenIds) {
					await get(`/accommodations/${id}${path}`, viewer).expect(seesHidden ? 200 : 404);
				}
			}
		});
	});

	// A guest answer here would hide the owner's own listing from them until the next sign-in
	it.each(['broken', 'expired'])(
		'a token that is %s gets 401 on every listing route',
		async (kind) => {
			const { id, email, role } = people.owner;
			const token =
				kind === 'expired'
					? app.get(JwtService).sign({ sub: id, email, role }, { expiresIn: -1 })
					: 'not-a-token';
			const paths = ['', '/search', `/${approvedId}`, `/${approvedId}/booked-dates`];
			for (const path of paths) {
				await request(app.getHttpServer())
					.get(`/accommodations${path}`)
					.set('Authorization', `Bearer ${token}`)
					.expect(401);
			}
		},
	);

	it('an approved listing that its owner edits leaves the public pages', async () => {
		await request(app.getHttpServer())
			.put(`/accommodations/${approvedId}`)
			.set('Authorization', authHeader(app, people.owner))
			.send({ name: 'New name' })
			.expect(200);

		await get(`/accommodations/${approvedId}`, 'guest').expect(404);
		expect(await app.get(PrismaService).accommodation.count()).toBe(3);
	});
});
