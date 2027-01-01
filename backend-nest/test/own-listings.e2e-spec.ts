import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Accommodation, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	startTestApp,
} from './test-app';

describe('The own listings of a person (e2e)', () => {
	let app: NestExpressApplication;
	let owner: User;
	let ids: number[];

	beforeAll(async () => {
		app = await startTestApp();
		await clearDatabase(app);
		owner = await createUser(app, 'owner@test.com');
		const stranger = await createUser(app, 'stranger@test.com');
		const own: number[] = [];
		for (let index = 0; index < 11; index++) {
			own.push((await createAccommodation(app, owner.id, { status: 'REJECTED' })).id);
			await createAccommodation(app, stranger.id);
		}
		// Saved at one moment: only the id keeps their order
		await app
			.get(PrismaService)
			.accommodation.updateMany({ data: { createdAt: new Date('2026-01-01') } });
		ids = own.reverse();
	});

	afterAll(async () => {
		await app.close();
	});

	const get = (query: string) =>
		request(app.getHttpServer())
			.get(`/accommodations/me${query}`)
			.set('Authorization', authHeader(app, owner));
	const idsOf = (listings: Accommodation[]) => listings.map(({ id }) => id);

	it('come as one list when no page is asked: a page opened before the deploy waits for it', async () => {
		const { body } = await get('').expect(200);
		expect(idsOf(body)).toEqual(ids);
	});

	it.each([
		['?page=0&size=5', { page: 0, size: 5, totalPages: 3 }, [0, 5]],
		['?page=2&size=5', { page: 2, size: 5, totalPages: 3 }, [10, 11]],
		['?page=3&size=5', { page: 3, size: 5, totalPages: 3 }, [11, 11]],
		['?page=1', { page: 1, size: 10, totalPages: 2 }, [10, 11]],
		['?size=4', { page: 0, size: 4, totalPages: 3 }, [0, 4]],
	])('%s: only own ones, the newest first', async (query, page, [start, end]) => {
		const { body } = await get(query).expect(200);
		expect({ ...body, content: idsOf(body.content) }).toEqual({
			...page,
			totalElements: 11,
			content: ids.slice(start, end),
		});
	});

	it.each(['?page=-1', '?size=0', '?size=1000000', '?page=x', '?userId=1'])(
		'%s is refused',
		async (query) => {
			await get(query).expect(400);
		},
	);
});
