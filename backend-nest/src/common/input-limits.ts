/** The forms have the same limits: `frontend/src/validation/limits.ts`. */
export const INPUT_LIMITS = {
	/** The biggest number of an `integer` column, and so the biggest id. */
	id: 2_147_483_647,
	page: 10_000,
	pageSize: 100,
	email: 254,
	personName: 100,
	passwordMin: 8,
	/** bcrypt only uses the first 72 bytes (not characters) of a password; longer input would be silently cut. */
	passwordBytes: 72,
	listingName: 120,
	city: 100,
	address: 200,
	area: 20,
	bedrooms: 50,
	guests: 50,
	amenities: 30,
	amenity: 50,
	image: 2048,
	/** The cover is not counted. */
	morePhotos: 7,
	description: 1000,
	searchAmenities: 10,
	latitude: 90,
	/** Named: the plugin of Swagger loses a field with a limit like `-INPUT_LIMITS.latitude`. */
	latitudeMin: -90,
	longitude: 180,
	longitudeMin: -180,
	sort: 50,
} as const;
