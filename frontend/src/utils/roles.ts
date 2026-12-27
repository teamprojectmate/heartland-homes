const LEGACY_ROLE_PREFIX = 'ROLE_';

/** Role without the legacy Spring prefix: 'ROLE_MANAGER' → 'MANAGER'. */
export const normalizeRole = <T extends string | null | undefined>(role: T): T =>
	(role?.startsWith(LEGACY_ROLE_PREFIX) ? role.slice(LEGACY_ROLE_PREFIX.length) : role) as T;
