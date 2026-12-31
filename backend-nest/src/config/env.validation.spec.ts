import 'reflect-metadata';
import { validate } from './env.validation';

const SECRET = 'a'.repeat(64);
const GOOD = {
	DATABASE_URL: 'postgresql://localhost/heartland',
	JWT_SECRET: 'j'.repeat(32),
	JWT_EXPIRATION: '1h',
	FRONTEND_URL: 'https://site.com',
	STRIPE_SECRET_KEY: 'sk_test_1',
	STRIPE_WEBHOOK_SECRET: 'whsec_1',
	VISITOR_PROXY_SECRET: SECRET,
};

/** A setting that nobody made is not there at all. */
const startWith = (change: object) => () =>
	validate(
		Object.fromEntries(
			Object.entries({ ...GOOD, ...change }).filter(([, value]) => value !== undefined),
		),
	);

describe('Settings at the start', () => {
	it.each<[string, object]>([
		['all of them', {}],
		['a token for 30 minutes', { JWT_EXPIRATION: '30m' }],
		['no lifetime of the token', { JWT_EXPIRATION: undefined }],
		['no secret of the site', { VISITOR_PROXY_SECRET: undefined }],
		['no address of the site', { FRONTEND_URL: undefined }],
		[
			'several addresses',
			{ FRONTEND_URL: 'http://localhost:5173, https://site.com,https://a.site.com' },
		],
		['no payments', { STRIPE_SECRET_KEY: undefined, STRIPE_WEBHOOK_SECRET: undefined }],
		['empty keys of payments', { STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '' }],
	])('accepts %s', (_case, change) => {
		expect(startWith(change)).not.toThrow();
	});

	it.each<[string, unknown]>([
		['DATABASE_URL', undefined],
		['DATABASE_URL', ''],
		['JWT_EXPIRATION', ''],
		['JWT_EXPIRATION', '3600'],
		['JWT_EXPIRATION', '0h'],
		['JWT_EXPIRATION', '10y'],
		['JWT_SECRET', undefined],
		['JWT_SECRET', 'j'.repeat(31)],
		['VISITOR_PROXY_SECRET', ''],
		['VISITOR_PROXY_SECRET', 'a'.repeat(63)],
		['VISITOR_PROXY_SECRET', 'a'.repeat(65)],
		['VISITOR_PROXY_SECRET', `${SECRET}\n`],
		['VISITOR_PROXY_SECRET', `"${SECRET}"`],
		['VISITOR_PROXY_SECRET', 'g'.repeat(64)],
		['FRONTEND_URL', ''],
		['FRONTEND_URL', 'site.com'],
		['FRONTEND_URL', '*'],
		['FRONTEND_URL', 'https://site.com/'],
		['FRONTEND_URL', 'https://site.com/home'],
		['FRONTEND_URL', 'ftp://site.com'],
		['FRONTEND_URL', 'https://site.com,'],
		['FRONTEND_URL', 'https://site.com https://a.site.com'],
		['STRIPE_SECRET_KEY', undefined],
		['STRIPE_SECRET_KEY', ''],
		['STRIPE_SECRET_KEY', 'pk_test_1'],
		['STRIPE_SECRET_KEY', 'sk_test_1 '],
		['STRIPE_WEBHOOK_SECRET', undefined],
		['STRIPE_WEBHOOK_SECRET', ''],
		['STRIPE_WEBHOOK_SECRET', 'sk_test_1'],
		['STRIPE_WEBHOOK_SECRET', 'whsec_1\n'],
	])('refuses %s = %j and names only it', (name, value) => {
		const others = Object.keys(GOOD).filter(
			(key) => key !== name && !(name.startsWith('STRIPE') && key.startsWith('STRIPE')),
		);
		const start = startWith({ [name]: value });

		expect(start).toThrow(name);
		for (const other of others) expect(start).not.toThrow(other);
	});

	it('names every wrong setting and never prints a value', () => {
		const wrong = {
			DATABASE_URL: '',
			JWT_SECRET: 'private-jwt',
			FRONTEND_URL: 'private-address',
			STRIPE_SECRET_KEY: 'private-key',
			VISITOR_PROXY_SECRET: 'private-proxy',
		};
		const start = () => validate(wrong);

		for (const name of Object.keys(wrong)) expect(start).toThrow(name);
		expect(start).not.toThrow('private');
	});
});
