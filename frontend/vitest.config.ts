import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		globals: true,
		environment: 'jsdom',
		setupFiles: './src/test/setup.ts',
		env: { VITE_API_URL: 'http://localhost:3000' },
		include: ['src/**/*.test.{ts,tsx}'],
	},
});
