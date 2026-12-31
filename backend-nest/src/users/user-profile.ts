import type { Prisma } from '@prisma/client';

/** What the API tells about a user: never the password. */
export const USER_SELECT = {
	id: true,
	email: true,
	firstName: true,
	lastName: true,
	role: true,
	isDemo: true,
	createdAt: true,
} as const satisfies Prisma.UserSelect;

export type UserProfile = Prisma.UserGetPayload<{ select: typeof USER_SELECT }>;
