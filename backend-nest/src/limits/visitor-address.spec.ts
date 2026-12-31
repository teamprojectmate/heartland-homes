import { visitorAddress } from './visitor-address';

const SECRET = 'a'.repeat(64);
const VISITOR = '203.0.113.7';
const VERCEL = '198.51.100.9';

const fromSite = (address: string | string[] | undefined, secret: string | string[] = SECRET) => ({
	'x-heartland-proxy-secret': secret as string,
	'x-heartland-visitor-address': address as string,
	'cf-connecting-ip': VERCEL,
});

describe('visitorAddress', () => {
	it.each([VISITOR, '2001:db8:1:2::3'])('takes the address %s that the site names', (address) => {
		expect(visitorAddress(fromSite(address), SECRET)).toBe(address);
	});

	it.each([
		['wrong', 'b'.repeat(64), SECRET],
		['shorter', 'a'.repeat(63), SECRET],
		['empty', '', SECRET],
		['sent twice', [SECRET, SECRET], SECRET],
		['sent, but the API has none', SECRET, undefined],
		['empty on both sides', '', ''],
	])('does not believe the header when the secret is %s', (_case, sent, own) => {
		expect(visitorAddress(fromSite(VISITOR, sent), own)).toBe(VERCEL);
	});

	it('does not believe the header without a secret', () => {
		const { 'x-heartland-proxy-secret': _, ...headers } = fromSite(VISITOR);
		expect(visitorAddress(headers, SECRET)).toBe(VERCEL);
	});

	it.each([
		undefined,
		'',
		'unknown',
		`${VISITOR}, ${VERCEL}`,
		`${VISITOR}:443`,
		[VISITOR, VERCEL],
		'10.1.2.3',
		'172.31.0.1',
		'192.168.1.1',
		'127.0.0.1',
		'169.254.1.1',
		'100.64.0.1',
		'0.0.0.0',
		'::1',
		'fd00::1',
		'fe80::1',
		'::ffff:10.0.0.1',
	])('uses the address of Cloudflare when the site names %j', (address) => {
		expect(visitorAddress(fromSite(address), SECRET)).toBe(VERCEL);
	});

	it.each([undefined, 'unknown', '10.0.0.1', `${VISITOR}, ${VERCEL}`])(
		'knows nobody when Cloudflare names %j',
		(address) => {
			expect(visitorAddress({ 'cf-connecting-ip': address }, SECRET)).toBeUndefined();
		},
	);

	it('never reads the headers that a visitor can write', () => {
		const forged = { 'x-forwarded-for': VISITOR, 'x-real-ip': VISITOR, 'true-client-ip': VISITOR };
		expect(visitorAddress(forged, SECRET)).toBeUndefined();
	});
});
