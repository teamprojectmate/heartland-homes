/** The API has the same limits: `backend-nest/src/common/input-limits.ts`. A test compares them. */
export const INPUT_LIMITS = {
	email: 254,
	personName: 100,
	passwordMin: 8,
	passwordBytes: 72,
	listingName: 120,
	city: 100,
	address: 200,
	area: 20,
	amenities: 30,
	amenity: 50,
	image: 2048,
	/** The cover is not counted. */
	morePhotos: 7,
	description: 1000,
	guests: 50,
	bedrooms: 50,
	latitude: 90,
	longitude: 180,
} as const;

/** As the API counts: an emoji is one letter, not two. */
export const lengthOf = (text: string): number =>
	Array.from(text.replace(/[\uFE0E\uFE0F]/g, '')).length;

export const bytesOf = (text: string): number => new TextEncoder().encode(text).length;
