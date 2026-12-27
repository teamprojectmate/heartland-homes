import './setup-env';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

/** Runs once before all test files. The tests need the tables that the real migrations create. */
export default function globalSetup(): void {
	execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
		cwd: join(__dirname, '..'),
		stdio: ['ignore', 'ignore', 'inherit'],
	});
}
