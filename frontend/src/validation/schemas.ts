import { z } from 'zod';
import { parseAmenities } from '../utils/accommodationPayload';
import { buildLocation } from '../utils/addressNormalization';
import { bytesOf, INPUT_LIMITS, lengthOf } from './limits';

// Otherwise zod tries to build code from text, and the content policy of the site reports it
z.config({ jitless: true });

// Validation messages use i18n keys — translated via t() in form components
const V = {
	emailRequired: 'validation.emailRequired',
	emailInvalid: 'validation.emailInvalid',
	passwordMin: 'validation.passwordMin',
	firstNameMin: 'validation.firstNameMin',
	lastNameMin: 'validation.lastNameMin',
	confirmPassword: 'validation.confirmPassword',
	passwordsNoMatch: 'validation.passwordsNoMatch',
	nameRequired: 'validation.nameRequired',
	typeRequired: 'validation.typeRequired',
	cityRequired: 'validation.cityRequired',
	dailyRateRequired: 'validation.dailyRateRequired',
	dailyRatePositive: 'validation.dailyRatePositive',
	dailyRateMax: 'validation.dailyRateMax',
	dailyRateDecimals: 'validation.dailyRateDecimals',
	checkInRequired: 'validation.checkInRequired',
	checkOutRequired: 'validation.checkOutRequired',
	checkOutAfterCheckIn: 'validation.checkOutAfterCheckIn',
	firstNameRequired: 'validation.firstNameRequired',
	lastNameRequired: 'validation.lastNameRequired',
	amenitiesRequired: 'validation.amenitiesRequired',
	imageHttps: 'validation.imageHttps',
	emailMax: 'validation.emailMax',
	passwordNewMin: 'validation.passwordNewMin',
	passwordBytes: 'validation.passwordBytes',
	personNameMax: 'validation.personNameMax',
	nameMax: 'validation.nameMax',
	cityMax: 'validation.cityMax',
	addressMax: 'validation.addressMax',
	sizeMax: 'validation.sizeMax',
	amenitiesMax: 'validation.amenitiesMax',
	amenityMax: 'validation.amenityMax',
	imageMax: 'validation.imageMax',
	latitudeRange: 'validation.latitudeRange',
	longitudeRange: 'validation.longitudeRange',
} as const;

const upTo = (limit: number) => (text: string) => lengthOf(text.trim()) <= limit;

const email = z
	.string()
	.min(1, V.emailRequired)
	.email(V.emailInvalid)
	.refine(upTo(INPUT_LIMITS.email), V.emailMax);

const listingName = z
	.string()
	.trim()
	.min(1, V.nameRequired)
	.refine(upTo(INPUT_LIMITS.listingName), V.nameMax);

const city = z.string().trim().min(1, V.cityRequired).refine(upTo(INPUT_LIMITS.city), V.cityMax);

// Not trimmed by the API
const size = z.string().refine((text) => lengthOf(text) <= INPUT_LIMITS.area, V.sizeMax);

const amenities = z
	.string()
	.refine((text) => parseAmenities(text).length > 0, V.amenitiesRequired)
	.refine((text) => parseAmenities(text).length <= INPUT_LIMITS.amenities, V.amenitiesMax)
	.refine((text) => parseAmenities(text).every(upTo(INPUT_LIMITS.amenity)), V.amenityMax);

/** An empty one means a listing without a point on the map. */
const coordinate = (limit: number, message: string) =>
	z.string().refine((text) => Math.abs(Number(text)) <= limit, message);

const latitude = coordinate(INPUT_LIMITS.latitude, V.latitudeRange);
const longitude = coordinate(INPUT_LIMITS.longitude, V.longitudeRange);

// The API has the same rule
const imageAddress = z
	.string()
	.trim()
	.regex(/^(https:\/\/[^\s/?#]\S*)?$/i, V.imageHttps)
	.refine(upTo(INPUT_LIMITS.image), V.imageMax);

// The API has the same limits
export const MAX_DAILY_RATE = 100_000;
const MONEY_DECIMAL_PLACES = 2;

const dailyRate = z
	.string()
	.min(1, V.dailyRateRequired)
	.refine((val) => Number(val) > 0, V.dailyRatePositive)
	.refine((val) => !(Number(val) > MAX_DAILY_RATE), V.dailyRateMax)
	.refine(
		(val) => Number(Number(val).toFixed(MONEY_DECIMAL_PLACES)) === Number(val),
		V.dailyRateDecimals,
	);

// ── Login ──
export const loginSchema = z.object({
	email,
	password: z.string().min(6, V.passwordMin),
});

export type LoginFormData = z.infer<typeof loginSchema>;

// ── Register ──
export const registerSchema = z
	.object({
		firstName: z
			.string()
			.trim()
			.min(2, V.firstNameMin)
			.refine(upTo(INPUT_LIMITS.personName), V.personNameMax),
		lastName: z
			.string()
			.trim()
			.min(2, V.lastNameMin)
			.refine(upTo(INPUT_LIMITS.personName), V.personNameMax),
		email,
		password: z
			.string()
			.refine((text) => lengthOf(text) >= INPUT_LIMITS.passwordMin, V.passwordNewMin)
			.refine((text) => bytesOf(text) <= INPUT_LIMITS.passwordBytes, V.passwordBytes),
		confirmPassword: z.string().min(1, V.confirmPassword),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: V.passwordsNoMatch,
		path: ['confirmPassword'],
	});

export type RegisterFormData = z.infer<typeof registerSchema>;

// ── Create Accommodation ──
export const accommodationSchema = z
	.object({
		name: listingName,
		type: z.string().min(1, V.typeRequired),
		region: z.string(),
		city,
		street: z.string(),
		houseNumber: z.string(),
		apartment: z.string(),
		size,
		latitude,
		longitude,
		amenities,
		dailyRate,
		image: imageAddress,
	})
	.refine((form) => upTo(INPUT_LIMITS.address)(buildLocation(form)), {
		message: V.addressMax,
		path: ['street'],
	});

export type AccommodationFormData = z.infer<typeof accommodationSchema>;

// ── Admin Edit Accommodation ──
export const adminAccommodationSchema = z.object({
	name: listingName,
	type: z.string().min(1, V.typeRequired),
	location: z.string().refine(upTo(INPUT_LIMITS.address), V.addressMax),
	city,
	latitude,
	longitude,
	size,
	amenities,
	dailyRate,
	image: imageAddress,
});

export type AdminAccommodationFormData = z.infer<typeof adminAccommodationSchema>;

// ── Edit My Accommodation ──
export const editMyAccommodationSchema = z
	.object({
		name: listingName,
		type: z.string().min(1, V.typeRequired),
		region: z.string(),
		city,
		location: z.string(),
		size,
		latitude,
		longitude,
		amenities,
		dailyRate,
		image: imageAddress,
	})
	.refine(
		({ region, city, location }) =>
			upTo(INPUT_LIMITS.address)(buildLocation({ region, city, street: location })),
		{ message: V.addressMax, path: ['location'] },
	);

export type EditMyAccommodationFormData = z.infer<typeof editMyAccommodationSchema>;

// ── Booking ──
export const bookingSchema = z
	.object({
		checkInDate: z.string().min(1, V.checkInRequired),
		checkOutDate: z.string().min(1, V.checkOutRequired),
		// Chosen from a list, so a wrong number cannot be entered
		guests: z.number(),
	})
	.refine((data) => new Date(data.checkOutDate) > new Date(data.checkInDate), {
		message: V.checkOutAfterCheckIn,
		path: ['checkOutDate'],
	});

export type BookingFormData = z.infer<typeof bookingSchema>;

// ── Profile ──
export const profileSchema = z.object({
	email: z.string().min(1, V.emailRequired).email(V.emailInvalid),
	firstName: z
		.string()
		.trim()
		.min(1, V.firstNameRequired)
		.refine(upTo(INPUT_LIMITS.personName), V.personNameMax),
	lastName: z
		.string()
		.trim()
		.min(1, V.lastNameRequired)
		.refine(upTo(INPUT_LIMITS.personName), V.personNameMax),
});

export type ProfileFormData = z.infer<typeof profileSchema>;
