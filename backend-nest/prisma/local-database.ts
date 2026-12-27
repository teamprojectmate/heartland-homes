import { Client } from 'pg';

/** `db` is the name of the database container in docker-compose.yml. */
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1', '[::1]', 'db'];
const TEST_DATABASE_SUFFIX = '_test';

/** The driver reads the address itself, because `?host=` at the end of the URL replaces the visible host. */
function readAddress(connectionString: string): Client {
	return new Client({ connectionString });
}

/** The seed deletes all data, so it must never reach the database of the real site. */
export function assertLocalDatabase(connectionString: string): void {
	const { host } = readAddress(connectionString);

	if (!LOCAL_HOSTS.includes(host)) {
		throw new Error(`Refused: the database host "${host}" is not local`);
	}
}

/** The tests delete all data before each test, so a local database for development is refused too. */
export function assertTestDatabase(connectionString: string): void {
	assertLocalDatabase(connectionString);
	const { database } = readAddress(connectionString);

	if (!database?.endsWith(TEST_DATABASE_SUFFIX)) {
		throw new Error(`Refused: the database name "${database}" does not end in "_test"`);
	}
}
