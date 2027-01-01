import { z } from 'zod';
import { decimalPlaces, readDecimal } from '../utils/decimalInput';
import { amenitiesOf, type ListingStart } from '../utils/listingForm';
import { INPUT_LIMITS, lengthOf } from './limits';

// Translation keys: the form shows them through t()
const V = {
	nameRequired: 'validation.nameRequired',
	nameMax: 'validation.nameMax',
	typeRequired: 'validation.typeRequired',
	cityRequired: 'validation.cityRequired',
	addressMax: 'validation.addressMax',
	dailyRateRequired: 'validation.dailyRateRequired',
	notNumber: 'validation.notNumber',
	dailyRatePositive: 'validation.dailyRatePositive',
	dailyRateMax: 'validation.dailyRateMax',
	decimalsMax: 'validation.decimalsMax',
	areaRange: 'validation.areaRange',
	guestsRequired: 'validation.guestsRequired',
	countRange: 'validation.countRange',
	latitudeRange: 'validation.latitudeRange',
	longitudeRange: 'validation.longitudeRange',
	amenitiesRequired: 'validation.amenitiesRequired',
	amenitiesMax: 'validation.amenitiesMax',
	amenityMax: 'validation.amenityMax',
	descriptionMax: 'validation.descriptionMax',
	imageHttps: 'validation.imageHttps',
	imageMax: 'validation.imageMax',
	photoTwice: 'validation.photoTwice',
} as const;

/** The cover and the others */
export const MAX_PHOTOS = 1 + INPUT_LIMITS.morePhotos;
/** The API has the same limit. */
export const MAX_DAILY_RATE = 100_000;
const MAX_AREA = 100_000;
const DECIMAL_PLACES = 2;

const upTo = (limit: number) => (text: string) => lengthOf(text.trim()) <= limit;
const isEmpty = (text: string) => text.trim() === '';

const listingName = z.string().refine(upTo(INPUT_LIMITS.listingName), V.nameMax);
const address = z.string().refine(upTo(INPUT_LIMITS.address), V.addressMax);
const description = z.string().refine(upTo(INPUT_LIMITS.description), V.descriptionMax);

/** Only the first thing that is wrong is told. */
const firstWrong = (checks: [message: string, isGood: (text: string) => boolean][]) =>
	z.string().superRefine((text, context) => {
		const wrong = checks.find(([, isGood]) => !isGood(text));
		if (wrong) context.addIssue({ code: 'custom', message: wrong[0] });
	});

const numberOf = (text: string) => readDecimal(text) ?? Number.NaN;
const isDecimal = (text: string) => readDecimal(text) !== null;
const hasFewDecimals = (text: string) => decimalPlaces(text) <= DECIMAL_PLACES;

const dailyRate = firstWrong([
	[V.dailyRateRequired, (text) => !isEmpty(text)],
	[V.notNumber, isDecimal],
	[V.dailyRatePositive, (text) => numberOf(text) > 0],
	[V.decimalsMax, hasFewDecimals],
	[V.dailyRateMax, (text) => numberOf(text) <= MAX_DAILY_RATE],
]);

const area = firstWrong([
	[V.notNumber, (text) => isEmpty(text) || isDecimal(text)],
	[V.decimalsMax, hasFewDecimals],
	[V.areaRange, (text) => isEmpty(text) || (numberOf(text) > 0 && numberOf(text) <= MAX_AREA)],
]);

const isCount = (limit: number) => (text: string) =>
	isEmpty(text) ||
	(Number.isInteger(numberOf(text)) && numberOf(text) >= 1 && numberOf(text) <= limit);

/** An empty one means a listing without a point on the map. */
const coordinate = (limit: number, message: string) =>
	firstWrong([[message, (text) => isEmpty(text) || Math.abs(numberOf(text)) <= limit]]);

// The API has the same rule
const PHOTO_ADDRESS = /^https:\/\/[^\s/?#]\S*$/i;
export const isPhotoAddress = (text: string): boolean => PHOTO_ADDRESS.test(text.trim());

const photo = z.object({
	url: firstWrong([
		[V.imageHttps, (text) => isEmpty(text) || isPhotoAddress(text)],
		[V.imageMax, upTo(INPUT_LIMITS.image)],
	]),
});

/** `start` is needed for the amenities: an untouched text is not split at its commas. */
export const listingSchema = (start: ListingStart) =>
	z
		.object({
			name: listingName.refine((text) => !isEmpty(text), V.nameRequired),
			nameUk: listingName,
			type: z.string().min(1, V.typeRequired),
			dailyRate,
			area,
			bedrooms: firstWrong([[V.countRange, isCount(INPUT_LIMITS.bedrooms)]]),
			maxGuests: firstWrong([
				[V.guestsRequired, (text) => !isEmpty(text)],
				[V.countRange, isCount(INPUT_LIMITS.guests)],
			]),
			city: z.string().min(1, V.cityRequired),
			location: address,
			locationUk: address,
			latitude: coordinate(INPUT_LIMITS.latitude, V.latitudeRange),
			longitude: coordinate(INPUT_LIMITS.longitude, V.longitudeRange),
			amenities: z.array(z.string()),
			otherAmenities: z.string(),
			description,
			descriptionUk: description,
			photos: z.array(photo).max(MAX_PHOTOS),
		})
		.superRefine((form, context) => {
			const wrong = (path: (string | number)[], message: string) =>
				context.addIssue({ code: 'custom', message, path });

			const names = amenitiesOf(form, start);
			if (names.length === 0) wrong(['amenities'], V.amenitiesRequired);
			if (names.length > INPUT_LIMITS.amenities) wrong(['otherAmenities'], V.amenitiesMax);
			if (!names.every(upTo(INPUT_LIMITS.amenity))) wrong(['otherAmenities'], V.amenityMax);

			// A point needs both
			if (isEmpty(form.latitude) !== isEmpty(form.longitude)) {
				if (isEmpty(form.latitude)) wrong(['latitude'], V.latitudeRange);
				else wrong(['longitude'], V.longitudeRange);
			}

			const urls = form.photos.map(({ url }) => url.trim());
			urls.forEach((url, index) => {
				if (url && urls.indexOf(url) < index) wrong(['photos', index, 'url'], V.photoTwice);
			});
		});
