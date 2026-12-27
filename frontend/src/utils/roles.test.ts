import { describe, expect, it } from 'vitest';
import { normalizeRole } from './roles';

describe('normalizeRole', () => {
	it('strips the legacy ROLE_ prefix', () => {
		expect(normalizeRole('ROLE_MANAGER')).toBe('MANAGER');
	});

	it('keeps a plain role and empty values as they are', () => {
		expect(normalizeRole('CUSTOMER')).toBe('CUSTOMER');
		expect(normalizeRole(null)).toBeNull();
		expect(normalizeRole(undefined)).toBeUndefined();
	});
});
