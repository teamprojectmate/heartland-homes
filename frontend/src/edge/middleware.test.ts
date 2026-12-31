import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	PROXY_SECRET_HEADER as API_SECRET_HEADER,
	VISITOR_ADDRESS_HEADER as API_VISITOR_HEADER,
} from '../../../backend-nest/src/limits/visitor-address';
import middleware, { config } from '../../middleware';
import vercel from '../../vercel.json';
import { PROXY_SECRET_HEADER, VISITOR_ADDRESS_HEADER } from './visitorHeaders';

const SECRET = 'c'.repeat(64);
const VISITOR = '203.0.113.7';
const FORGED = '8.8.8.8';

/** What the API gets. `next()` hands the headers over to Vercel in headers of its own answer. */
const sentToApi = (headers: HeadersInit): Record<string, string | null> => {
	const answer = middleware(new Request('https://site.example/api/users', { headers })).headers;
	expect(answer.get('x-middleware-next')).toBe('1');
	const names = answer.get('x-middleware-override-headers')?.split(',') ?? [];
	return Object.fromEntries(
		names.map((name) => [name, answer.get(`x-middleware-request-${name}`)]),
	);
};

beforeEach(() => {
	vi.stubEnv('VISITOR_PROXY_SECRET', SECRET);
});
afterEach(() => {
	vi.unstubAllEnvs();
});

describe('middleware of the site', () => {
	it.each([VISITOR, '2001:db8:1:2::3'])('names the visitor %s next to the secret', (address) => {
		const own = {
			authorization: 'Bearer token',
			'content-type': 'application/json',
			cookie: 'heartland_session=key',
		};
		expect(sentToApi({ ...own, 'x-real-ip': address })).toEqual({
			...own,
			[PROXY_SECRET_HEADER]: SECRET,
			[VISITOR_ADDRESS_HEADER]: address,
		});
	});

	it('replaces what the visitor wrote about themselves', () => {
		const sent = sentToApi({
			'X-Heartland-Proxy-Secret': 'd'.repeat(64),
			'X-Heartland-Visitor-Address': FORGED,
			'X-Forwarded-For': FORGED,
			'X-Vercel-Forwarded-For': FORGED,
			'X-Real-IP': VISITOR,
		});
		expect(sent).toEqual({ [PROXY_SECRET_HEADER]: SECRET, [VISITOR_ADDRESS_HEADER]: VISITOR });
	});

	it.each<[string, string | undefined, string | undefined]>([
		['no secret', undefined, VISITOR],
		['a secret with a line break', `${SECRET}\n`, VISITOR],
		['no address', SECRET, undefined],
		['a word for the address', SECRET, 'unknown'],
		['two addresses', SECRET, `${VISITOR}, ${FORGED}`],
	])('with %s sends neither its own headers nor the forged ones', (_case, secret, address) => {
		vi.stubEnv('VISITOR_PROXY_SECRET', secret);
		const sent = sentToApi({
			cookie: 'heartland_session=key',
			[PROXY_SECRET_HEADER]: SECRET,
			[VISITOR_ADDRESS_HEADER]: FORGED,
			...(address && { 'x-real-ip': address }),
		});
		expect(sent).toEqual({ cookie: 'heartland_session=key' });
	});

	it('calls the headers as the API does', () => {
		expect([PROXY_SECRET_HEADER, VISITOR_ADDRESS_HEADER]).toEqual([
			API_SECRET_HEADER,
			API_VISITOR_HEADER,
		]);
	});

	it('stands before every request to the API, next to it', () => {
		const toApi = vercel.rewrites.filter(({ destination }) => destination.startsWith('https:'));
		expect(toApi.map(({ source }) => source)).toEqual([config.matcher]);
		expect(config.runtime).toBe('nodejs');
		expect(vercel.regions).toEqual(['fra1']);
	});
});
