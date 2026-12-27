import { afterEach, describe, expect, it, vi } from 'vitest';

describe('api address', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
	});

	it('uses VITE_API_URL as the base address', async () => {
		vi.stubEnv('VITE_API_URL', 'http://api.test');
		const { default: api } = await import('./axios');
		expect(api.defaults.baseURL).toBe('http://api.test');
	});

	it('names the missing variable when the address is not set', async () => {
		vi.stubEnv('VITE_API_URL', '');
		await expect(import('./axios')).rejects.toThrow('VITE_API_URL is not set');
	});
});
