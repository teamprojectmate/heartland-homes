import { assertTestDatabase } from '../prisma/local-database';

// Set before the app is imported, so that a developer's own .env cannot change the test results
// or lead the tests to a real database. The keys are made up.
const testDatabaseUrl =
	process.env['TEST_DATABASE_URL'] ??
	'postgresql://heartland:heartland123@localhost:5434/heartland_test';

assertTestDatabase(testDatabaseUrl);

process.env['DATABASE_URL'] = testDatabaseUrl;
process.env['DATABASE_URL_UNPOOLED'] = testDatabaseUrl; // migrations prefer this address
process.env['RENDER_GIT_COMMIT'] = 'test-commit';
process.env['FRONTEND_URL'] = 'http://localhost:5173';
process.env['JWT_SECRET'] = 'test-secret-that-is-at-least-32-chars';
process.env['STRIPE_SECRET_KEY'] = 'sk_test_fake';
process.env['STRIPE_WEBHOOK_SECRET'] = 'whsec_fake';
