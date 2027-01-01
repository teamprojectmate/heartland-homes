import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Accommodation, User } from '@prisma/client';
import request from 'supertest';
import { LISTING_CHANGED } from '../src/accommodations/listing-messages';
import { PrismaService } from '../src/prisma/prisma.service';
import {
	authHeader,
	clearDatabase,
	createAccommodation,
	createUser,
	expectWaiting,
	inOrder,
	startTestApp,
} from './test-app';

describe('A manager approves the listing they looked at (e2e)', () => {
	let app: NestExpressApplication;
	let prisma: PrismaService;
	let owner: User;
	let manager: User;
	let listing: Accommodation;
	let seenAt: string;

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
		manager = await createUser(app, 'manager@test.com', 'MANAGER');
		listing = await createAccommodation(app, owner.id, { status: 'REQUIRES_VERIFICATION' });
		const { body } = await request(app.getHttpServer())
			.get(`/accommodations/${listing.id}`)
			.set('Authorization', authHeader(app, manager))
			.expect(200);
		seenAt = body.updatedAt;
	});

	const decide = (body: object) =>
		request(app.getHttpServer())
			.patch(`/accommodations/${listing.id}/status`)
			.set('Authorization', authHeader(app, manager))
			.send(body);

	const edit = () =>
		request(app.getHttpServer())
			.put(`/accommodations/${listing.id}`)
			.set('Authorization', authHeader(app, owner))
			.send({ name: 'Another name' });

	const readSaved = () =>
		prisma.accommodation.findUniqueOrThrow({
			where: { id: listing.id },
			select: { name: true, status: true },
		});

	it('the listing is the same: the decision is saved', async () => {
		await decide({ status: 'PERMITTED', updatedAt: seenAt }).expect(200);
		expect(await readSaved()).toEqual({ name: 'Test Hotel', status: 'PERMITTED' });
	});

	it('the owner changed it meanwhile: nothing is saved', async () => {
		await edit().expect(200);

		for (const status of ['PERMITTED', 'REJECTED']) {
			const { body } = await decide({ status, updatedAt: seenAt }).expect(409);
			expect(body.message).toBe(LISTING_CHANGED);
		}
		expect(await readSaved()).toEqual({ name: 'Another name', status: 'REQUIRES_VERIFICATION' });
	});

	it('an edit that is saved just before the decision stops it', async () => {
		const answers = await inOrder(prisma, 'accommodations', listing.id, [
			edit,
			() => decide({ status: 'PERMITTED', updatedAt: seenAt }),
		]);
		expect(answers).toEqual([200, 409]);
		expect(await readSaved()).toEqual({ name: 'Another name', status: 'REQUIRES_VERIFICATION' });
	});

	it('an edit right after the decision goes back to moderation', async () => {
		const answers = await inOrder(prisma, 'accommodations', listing.id, [
			() => decide({ status: 'PERMITTED', updatedAt: seenAt }),
			edit,
		]);
		expect(answers).toEqual([200, 200]);
		expect(await readSaved()).toEqual({ name: 'Another name', status: 'REQUIRES_VERIFICATION' });
	});

	it('two different decisions at once: only the first one is saved', async () => {
		const answers = await inOrder(prisma, 'accommodations', listing.id, [
			() => decide({ status: 'REJECTED', updatedAt: seenAt }),
			() => decide({ status: 'PERMITTED', updatedAt: seenAt }),
		]);
		expect(answers).toEqual([200, 409]);
		expect((await readSaved()).status).toBe('REJECTED');
	});

	it.each([
		['became a demo one', 409, () => ({ demoKind: 'SEED' as const })],
		['was deleted', 404, () => undefined],
	])('the listing %s while the decision waited', async (_name, expected, change) => {
		let answer: Promise<number> | undefined;
		await prisma.$transaction(async (tx) => {
			await tx.$queryRaw`SELECT id FROM accommodations WHERE id = ${listing.id} FOR UPDATE`;
			answer = (async () => (await decide({ status: 'PERMITTED' })).status)();
			await expectWaiting(prisma, 1);
			const data = change();
			await (data
				? tx.accommodation.update({ where: { id: listing.id }, data })
				: tx.accommodation.delete({ where: { id: listing.id } }));
		});
		expect(await answer).toBe(expected);
		expect(await prisma.accommodation.count({ where: { status: 'PERMITTED' } })).toBe(0);
	});

	it('the page of today sends no version and still works', async () => {
		await edit().expect(200);
		await decide({ status: 'PERMITTED' }).expect(200);
	});

	it.each([null, '', 'yesterday', 5, ['2027-01-01T00:00:00.000Z']])(
		'the version %j is refused',
		async (updatedAt) => {
			await decide({ status: 'PERMITTED', updatedAt }).expect(400);
			expect((await readSaved()).status).toBe('REQUIRES_VERIFICATION');
		},
	);
});
