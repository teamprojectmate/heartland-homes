import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { SessionCookie } from './session-cookie';

const KEY = 'aB3_-'.repeat(8).concat('xyz');
const cookieIn = (NODE_ENV: string | undefined) =>
	new SessionCookie({ get: () => NODE_ENV } as unknown as ConfigService);

describe('SessionCookie', () => {
	it.each([
		['production', true],
		['development', false],
		[undefined, false],
	])('in %s: needs https is %s', (environment, secure) => {
		const response = { cookie: jest.fn(), clearCookie: jest.fn() };
		const cookie = cookieIn(environment);
		cookie.set(response as unknown as Response, KEY);
		cookie.clear(response as unknown as Response);

		const options = { httpOnly: true, secure, sameSite: 'lax', path: '/api/auth' };
		const maxAge = 7 * 24 * 60 * 60 * 1000;
		expect(response.cookie).toHaveBeenCalledWith('heartland_session', KEY, { ...options, maxAge });
		// The browser removes a cookie only when it is named with the same settings
		expect(response.clearCookie).toHaveBeenCalledWith('heartland_session', options);
	});

	it.each<[string, unknown, string | undefined]>([
		['a key', KEY, KEY],
		['no cookie', undefined, undefined],
		['an object', { gt: '' }, undefined],
		['a short key', KEY.slice(1), undefined],
		['a long key', `${KEY}a`, undefined],
		['a line after the key', `${KEY}\n`, undefined],
		['other letters', `${KEY.slice(1)}!`, undefined],
	])('reads %s', (_case, value, expected) => {
		const request = { cookies: { heartland_session: value } } as unknown as Request;
		expect(cookieIn('production').read(request)).toBe(expected);
	});
});
