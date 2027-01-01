import type { TFunction } from 'i18next';
import type { Accommodation } from '../types';
import { parseAmenities } from './accommodationPayload';
import { SEARCH_AMENITIES } from './accommodationSearch';
import { decimalText, readDecimal } from './decimalInput';
import { findAmenity, findCity, mapAmenity } from './translations';

/** The fields of the form hold what is typed, so the numbers are texts. */
export type ListingFormData = {
	name: string;
	nameUk: string;
	type: string;
	dailyRate: string;
	area: string;
	bedrooms: string;
	maxGuests: string;
	city: string;
	location: string;
	locationUk: string;
	latitude: string;
	longitude: string;
	/** Of the known ones, which have boxes */
	amenities: string[];
	otherAmenities: string;
	description: string;
	descriptionUk: string;
	/** The first one is the cover */
	photos: { url: string }[];
};

export type ListingPayload = Pick<Accommodation, 'name' | 'city' | 'amenities' | 'dailyRate'> & {
	type: string;
	nameUk: string | null;
	location: string | null;
	locationUk: string | null;
	latitude: number | null;
	longitude: number | null;
	size: string | null;
	bedrooms: number | null;
	maxGuests: number | null;
	image: string | null;
	images: string[];
	description: string | null;
	descriptionUk: string | null;
};

/** What the form was opened with: a field nobody has touched is saved as it was. */
export type ListingStart = {
	form: ListingFormData;
	otherAmenities: string[];
	amenities: string[];
	/** The area, when it is a text that the field of a number cannot show */
	areaText: string | null;
	size: string | null;
};

const NEW_LISTING: ListingFormData = {
	name: '',
	nameUk: '',
	type: 'HOUSE',
	dailyRate: '',
	area: '',
	bedrooms: '',
	maxGuests: '',
	city: '',
	location: '',
	locationUk: '',
	latitude: '',
	longitude: '',
	amenities: [],
	otherAmenities: '',
	description: '',
	descriptionUk: '',
	photos: [{ url: '' }],
};

const AREA = /^(\d+(?:[.,]\d+)?)\s*[mм][²2]$/i;
/** The old form wrote it in place of an empty area. */
const NO_AREA = '—';

/** The name as the search knows it, when the amenity has a box. */
const boxOf = (name: string): string | undefined => {
	const known = findAmenity(name);
	return known && SEARCH_AMENITIES.find((box) => findAmenity(box) === known);
};

const textOf = (value: string | number | null | undefined): string => String(value ?? '');

const formOf = (listing: Accommodation, lang: string): ListingFormData => ({
	...NEW_LISTING,
	name: textOf(listing.name),
	nameUk: textOf(listing.nameUk),
	type: textOf(listing.type),
	dailyRate: decimalText(Number(listing.dailyRate), lang),
	bedrooms: textOf(listing.bedrooms),
	maxGuests: textOf(listing.maxGuests),
	city: findCity(listing.city)?.value ?? listing.city,
	location: textOf(listing.location),
	locationUk: textOf(listing.locationUk),
	latitude: textOf(listing.latitude),
	longitude: textOf(listing.longitude),
	description: textOf(listing.description),
	descriptionUk: textOf(listing.descriptionUk),
	photos: [listing.image, ...(listing.images ?? [])].flatMap((url) => (url ? [{ url }] : [])),
});

export const startOf = (
	listing: Accommodation | undefined,
	t: TFunction,
	lang: string,
): ListingStart => {
	if (!listing)
		return { form: NEW_LISTING, otherAmenities: [], amenities: [], areaText: null, size: null };

	const size = listing.size && listing.size !== NO_AREA ? listing.size : null;
	const area = readDecimal(size?.match(AREA)?.[1] ?? '');
	const amenities = listing.amenities.map((name) => boxOf(name) ?? name);
	const otherAmenities = amenities.filter((name) => !boxOf(name));
	const shownName = (name: string) => (findAmenity(name) ? mapAmenity(name, t).label : name);

	return {
		form: {
			...formOf(listing, lang),
			area: area === null ? '' : decimalText(area, lang),
			amenities: SEARCH_AMENITIES.filter((box) => amenities.includes(box)),
			otherAmenities: otherAmenities.map(shownName).join(', '),
		},
		otherAmenities,
		amenities,
		areaText: area === null ? size : null,
		size,
	};
};

/** The chosen ones in the saved order, then the new ones. */
export const amenitiesOf = (
	form: Pick<ListingFormData, 'amenities' | 'otherAmenities'>,
	start: ListingStart,
): string[] => {
	// A typed name can be the translation of a saved one
	const asSaved = (typed: string) =>
		start.otherAmenities.find(
			(name) => name === typed || (findAmenity(typed) && findAmenity(name) === findAmenity(typed)),
		) ?? typed;
	// A saved name can have a comma inside: an untouched text must not be split
	const others =
		form.otherAmenities === start.form.otherAmenities
			? start.otherAmenities
			: parseAmenities(form.otherAmenities).map((typed) => boxOf(typed) ?? asSaved(typed));

	const chosen = [...form.amenities, ...others];
	return [...new Set([...start.amenities.filter((name) => chosen.includes(name)), ...chosen])];
};

const sizeOf = ({ area }: ListingFormData, start: ListingStart): string | null => {
	if (area === start.form.area) return start.size;
	const number = readDecimal(area);
	return number === null ? null : `${number}m²`;
};

const textOrNull = (text: string): string | null => text.trim() || null;

/** `form` has passed `listingSchema`. */
export const payloadOf = (form: ListingFormData, start: ListingStart): ListingPayload => {
	const [cover = null, ...morePhotos] = form.photos.map(({ url }) => url.trim()).filter(Boolean);

	return {
		name: form.name.trim(),
		nameUk: textOrNull(form.nameUk),
		type: form.type,
		dailyRate: readDecimal(form.dailyRate) ?? 0,
		size: sizeOf(form, start),
		bedrooms: readDecimal(form.bedrooms),
		maxGuests: readDecimal(form.maxGuests),
		city: form.city,
		location: textOrNull(form.location),
		locationUk: textOrNull(form.locationUk),
		latitude: readDecimal(form.latitude),
		longitude: readDecimal(form.longitude),
		amenities: amenitiesOf(form, start),
		description: textOrNull(form.description),
		descriptionUk: textOrNull(form.descriptionUk),
		image: cover,
		images: morePhotos,
	};
};
