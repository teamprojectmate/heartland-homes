import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		environment: 'jsdom',
		setupFiles: './src/test/setup.ts',
		testTimeout: 10_000,
		env: { VITE_API_URL: 'http://localhost:3000' },
		include: ['src/**/*.test.{ts,tsx}'],
		coverage: {
			// Without this list the report leaves out files that no test opens.
			include: ['src/**/*.{ts,tsx}'],
			exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/**/*.d.ts'],
		},
	},
});
