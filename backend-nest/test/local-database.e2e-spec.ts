import { assertLocalDatabase, assertTestDatabase } from '../prisma/local-database';

describe('Protection of real databases', () => {
	it.each(['localhost', '127.0.0.1', '[::1]', 'db'])('should allow the local host %s', (host) => {
		expect(() => assertLocalDatabase(`postgresql://u:p@${host}:5432/heartland`)).not.toThrow();
	});

	it.each([
		['a remote host', 'postgresql://u:p@db.example.com/heartland_test'],
		['a remote host that starts like a local one', 'postgresql://u:p@localhost.example.com/x_test'],
		[
			'a remote host at the end of the URL',
			'postgresql://u:p@localhost/x_test?host=db.example.com',
		],
	])('should refuse %s', (_case, url) => {
		expect(() => assertLocalDatabase(url)).toThrow('is not local');
		expect(() => assertTestDatabase(url)).toThrow('is not local');
	});

	it('should refuse to run the tests on a local database that is not for tests', () => {
		expect(() => assertTestDatabase('postgresql://u:p@localhost/heartland_homes')).toThrow(
			'does not end in "_test"',
		);
	});

	it('should allow a local test database', () => {
		expect(() => assertTestDatabase('postgresql://u:p@localhost/heartland_test')).not.toThrow();
	});
});
