import { createHmac } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { authHeader, clearDatabase, createUser, errorOfQuery, startTestApp } from './test-app';

const PASSWORD = 'password123';
const EMAIL = 'person@test.com';
const PROFILE = ['createdAt', 'email', 'firstName', 'id', 'isDemo', 'lastName', 'role'];
const DAY_MS = 24 * 60 * 60 * 1000;
const AUTH_ROUTES = ['login', 'demo', 'registration', 'refresh', 'logout'];

describe('Sessions (e2e)', () => {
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
		const password = await bcrypt.hash(PASSWORD, 4);
		const data = { email: EMAIL, password, firstName: 'Test', lastName: 'Person' };
		userId = (await prisma.user.create({ data })).id;
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	const post = (route: string, cookie = '', body: object = {}) =>
		request(app.getHttpServer()).post(`/auth/${route}`).set('Cookie', cookie).send(body);
	const signIn = async (cookie = '') => {
		const answer = await post('login', cookie, { email: EMAIL, password: PASSWORD }).expect(200);
		const setCookie = answer.headers['set-cookie']?.[0] ?? '';
		// The key in the body would be open to every script of the page
		expect(Object.keys(answer.body).sort()).toEqual(['token', 'user']);
		return { ...answer.body, setCookie, cookie: setCookie.split(';')[0] ?? '' };
	};
	const me = (token: string) =>
		request(app.getHttpServer()).get('/users/me').set('Authorization', `Bearer ${token}`);

	it('the key is only in the cookie, and the database keeps its hash', async () => {
		const { setCookie, cookie, token, user } = await signIn();

		expect(setCookie).toMatch(
			/^heartland_session=[\w-]{43}; Max-Age=604800; Path=\/api\/auth; Expires=[^;]+; HttpOnly; SameSite=Lax$/,
		);
		expect(Object.keys(user).sort()).toEqual(PROFILE);
		const [row, ...others] = await prisma.session.findMany();
		expect(others).toEqual([]);
		expect(row).toMatchObject({ userId, tokenHash: expect.stringMatching(/^[0-9a-f]{64}$/) });
		expect(JSON.stringify([row, token, user])).not.toContain(cookie.split('=')[1]);
		const lifetime = (row?.expiresAt.getTime() ?? 0) - Date.now();
		expect(Math.abs(lifetime - 7 * DAY_MS)).toBeLessThan(60_000);
	});

	it('two sign-ins of one account do not touch each other', async () => {
		const first = await signIn();
		const second = await signIn();

		const { headers } = await post('logout', first.cookie).expect(200);

		expect(headers['set-cookie']?.[0]).toMatch(
			/^heartland_session=; Path=\/api\/auth; Expires=Thu, 01 Jan 1970 [^;]+; HttpOnly; SameSite=Lax$/,
		);
		await me(first.token).expect(401);
		await post('refresh', first.cookie).expect(401);
		await me(second.token).expect(200);
		await post('refresh', second.cookie).expect(200);
	});

	it('two tabs that reload at once both stay signed in', async () => {
		const { cookie } = await signIn();

		const answers = await Promise.all([post('refresh', cookie), post('refresh', cookie)]);

		for (const { status, body, headers } of answers) {
			expect([status, headers['set-cookie']]).toEqual([200, undefined]);
			expect(Object.keys(body).sort()).toEqual(['token', 'user']);
			expect(Object.keys(body.user).sort()).toEqual(PROFILE);
			await me(body.token).expect(200);
		}
	});

	it('a sign-in ends the session that this browser had', async () => {
		const first = await signIn();
		const second = await signIn(first.cookie);

		await me(first.token).expect(401);
		await me(second.token).expect(200);
		expect(await prisma.session.count()).toBe(1);
	});

	it('a wrong password does not end it', async () => {
		const { cookie, token } = await signIn();
		const { headers } = await post('login', cookie, { email: EMAIL, password: 'no' }).expect(401);

		expect(headers['set-cookie']).toBeUndefined();
		await me(token).expect(200);
	});

	it('a new session that cannot be saved does not end it', async () => {
		const { cookie, token } = await signIn();
		jest.spyOn(Logger.prototype, 'error').mockImplementation();
		jest.spyOn(prisma.session, 'create').mockRejectedValueOnce(new Error('busy'));

		const { headers } = await post('login', cookie, { email: EMAIL, password: PASSWORD }).expect(
			500,
		);

		expect(headers['set-cookie']).toBeUndefined();
		await me(token).expect(200);
	});

	it('a new role works with the token that was given before', async () => {
		const { token } = await signIn();
		const users = () =>
			request(app.getHttpServer()).get('/users').set('Authorization', `Bearer ${token}`);

		await users().expect(403);
		await prisma.user.update({ where: { id: userId }, data: { role: 'MANAGER' } });
		await users().expect(200);
		await prisma.user.update({ where: { id: userId }, data: { role: 'CUSTOMER' } });
		await users().expect(403);
	});

	it('a deleted user is out at once', async () => {
		const { token, cookie } = await signIn();
		const manager = await createUser(app, 'manager@test.com', 'MANAGER');

		await request(app.getHttpServer())
			.delete(`/users/${userId}`)
			.set('Authorization', authHeader(app, manager))
			.expect(200);

		await me(token).expect(401);
		await post('refresh', cookie).expect(401);
		expect(await prisma.session.count({ where: { userId } })).toBe(0);
	});

	it('ends after 7 days, and the next sign-in deletes the row', async () => {
		const { token, cookie } = await signIn();
		const open = await signIn();
		const first = await prisma.session.findFirstOrThrow({ orderBy: { id: 'asc' } });
		await prisma.session.update({ where: { id: first.id }, data: { expiresAt: new Date() } });

		await me(token).expect(401);
		await post('refresh', cookie).expect(401);
		await signIn();

		const left = await prisma.session.findMany();
		expect(left).toHaveLength(2);
		expect(left.map(({ id }) => id)).not.toContain(first.id);
		await me(open.token).expect(200);
	});

	it('a sign-in works when the old rows cannot be deleted', async () => {
		const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
		const error = await errorOfQuery(prisma, 'private');
		jest.spyOn(prisma.session, 'deleteMany').mockRejectedValueOnce(error);

		const { token } = await signIn();

		await me(token).expect(200);
		expect(warn).toHaveBeenCalledWith(
			'Old sessions are not deleted: PrismaClientKnownRequestError P2010 22P02',
		);
	});

	it('signing out needs no session', async () => {
		for (const cookie of ['', 'heartland_session=broken', `heartland_session=${'a'.repeat(43)}`]) {
			const { headers } = await post('logout', cookie).expect(200);
			expect(headers['set-cookie']?.[0]).toContain('heartland_session=;');
		}
	});

	it.each([
		'',
		'heartland_session=',
		'heartland_session=broken',
		`heartland_session=${'a'.repeat(43)}`,
		'heartland_session=j:{"gt":""}',
		'heartland_session=j:null',
		'heartland_session=%E0%A4%A',
		'heartland_session=%00',
		`heartland_session=${'a'.repeat(5000)}`,
	])('the cookie "%.60s" is no session', async (cookie) => {
		await post('refresh', cookie).expect(401);
		await post('login', cookie, { email: EMAIL, password: PASSWORD }).expect(200);
	});

	describe('a token of another kind', () => {
		const sessionOf = async () => {
			await signIn();
			return (await prisma.session.findFirstOrThrow()).id;
		};

		it('is refused', async () => {
			const sid = await sessionOf();
			const other = await createUser(app, 'other@test.com', 'MANAGER');
			const good = { sub: userId, sid, tokenType: 'access' };
			const jwt = app.get(JwtService);
			await me(jwt.sign(good)).expect(200);

			for (const token of [
				jwt.sign({ sub: userId, tokenType: 'refresh', jti: 'x' }, { expiresIn: '7d' }),
				jwt.sign({ ...good, tokenType: 'refresh' }),
				jwt.sign({ sub: userId, email: EMAIL, role: 'MANAGER' }),
				jwt.sign({ ...good, sub: other.id }),
				jwt.sign(good, { algorithm: 'HS512' }),
				jwt.sign(good, { expiresIn: -1 }),
				jwt.sign(good, { secret: 'another-secret-that-is-at-least-32-chars' }),
			]) {
				await me(token).expect(401);
			}
		});

		it('without a signature is refused', async () => {
			const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');
			const body = encode({ sub: userId, sid: await sessionOf(), tokenType: 'access' });

			await me(`${encode({ alg: 'none', typ: 'JWT' })}.${body}.`).expect(401);
			const head = encode({ alg: 'HS256', typ: 'JWT' });
			const signature = createHmac('sha256', '').update(`${head}.${body}`).digest('base64url');
			await me(`${head}.${body}.${signature}`).expect(401);
		});
	});

	describe('a form on another site', () => {
		it.each(AUTH_ROUTES)('cannot use /auth/%s', async (route) => {
			const { cookie, token } = await signIn();
			const fields = `email=${EMAIL}&password=${PASSWORD}&role=CUSTOMER`;
			const json = JSON.stringify({ email: EMAIL, password: PASSWORD });
			const bodies: [string | undefined, string | undefined][] = [
				['application/x-www-form-urlencoded', fields],
				['multipart/form-data; boundary=x', '--x--'],
				['text/plain', json],
				['text/plain; application/json', json],
				['application/x-www-form-urlencoded', undefined],
				[undefined, undefined],
			];
			for (const [type, body] of bodies) {
				const call = request(app.getHttpServer()).post(`/auth/${route}`).set('Cookie', cookie);
				if (type) call.set('Content-Type', type);
				const { status, headers } = await call.send(body);
				expect([type, status, headers['set-cookie']]).toEqual([type, 415, undefined]);
			}
			await me(token).expect(200);
		});

		it('is not read by the other routes', async () => {
			const manager = await createUser(app, 'manager@test.com', 'MANAGER');
			await request(app.getHttpServer())
				.put('/users/me')
				.set('Authorization', authHeader(app, manager))
				.type('form')
				.send('firstName=Other')
				.expect(200);
			const { firstName } = await prisma.user.findUniqueOrThrow({ where: { id: manager.id } });
			expect(firstName).toBe('Test');
		});
	});

	it('registration opens no session and does not show the password', async () => {
		const { body, headers } = await post('registration', '', {
			email: 'new@test.com',
			password: PASSWORD,
			firstName: 'New',
			lastName: 'Person',
		}).expect(201);

		expect(headers['set-cookie']).toBeUndefined();
		expect(Object.keys(body).sort()).toEqual(PROFILE);
		expect(await prisma.session.count()).toBe(0);
	});

	it('answers of sign-in and of closed routes are never stored', async () => {
		const { cookie, token } = await signIn();
		const listings = () => request(app.getHttpServer()).get('/accommodations');
		const calls: [string, request.Test, string | undefined][] = [
			['refresh', post('refresh', cookie), 'no-store'],
			['refused refresh', post('refresh'), 'no-store'],
			['refused sign-in', post('login'), 'no-store'],
			['profile', me(token), 'no-store'],
			['refused profile', me('x'), 'no-store'],
			['listings of an owner', listings().set('Authorization', `Bearer ${token}`), 'no-store'],
			['listings of a guest', listings(), undefined],
		];
		for (const [name, call, expected] of calls) {
			const { headers } = await call;
			expect([name, headers['cache-control']]).toEqual([name, expected]);
		}
	});
});
