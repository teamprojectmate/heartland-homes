import type { Prisma } from '@prisma/client';

/** A list shows only the cover: these long fields come with one listing, `GET /accommodations/:id`. */
export const NOT_IN_LISTS = {
	description: true,
	descriptionUk: true,
	images: true,
} as const satisfies Prisma.AccommodationOmit;
