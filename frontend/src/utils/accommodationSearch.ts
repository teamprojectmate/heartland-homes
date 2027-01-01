import { INPUT_LIMITS } from '../validation/limits';
import { cleanCount, cleanStay, readStay, type Stay } from './stay';
import { findCity, typeTranslations } from './translations';

export type SearchFilters = Stay & {
	city: string;
	type: string;
	minDailyRate: string;
	maxDailyRate: string;
	bedrooms: string;
	/** Names of SEARCH_AMENITIES with commas between them, as in the address and in the API. */
	amenities: string;
};

/** Pages are counted from 1, as the visitor sees them. */
export type AccommodationSearch = { filters: SearchFilters; page: number };

export const NO_FILTERS: SearchFilters = {
	city: '',
	checkIn: '',
	checkOut: '',
	guests: '',
	type: '',
	minDailyRate: '',
	maxDailyRate: '',
	bedrooms: '',
	amenities: '',
};

/** The ones behind the button «More filters». */
const MORE_FILTERS = ['type', 'minDailyRate', 'maxDailyRate', 'bedrooms', 'amenities'] as const;

/** Each chosen one by itself, two amenities are two. */
export const chosenMore = (filters: SearchFilters): string[] =>
	MORE_FILTERS.flatMap((name) =>
		filters[name]
			.split(',')
			.filter(Boolean)
			.map((value) => `${name}=${value}`),
	);

/** Where, when and how many people: what the visitor came with. */
export const withoutMore = (filters: SearchFilters): SearchFilters => ({
	...filters,
	...Object.fromEntries(MORE_FILTERS.map((name) => [name, ''])),
});

/** The amenities a visitor can search by, named as the API stores them. */
export const SEARCH_AMENITIES = [
	'WiFi',
	'Kitchen',
	'Parking',
	'Air Conditioning',
	'Washing Machine',
	'Pool',
	'Shelter',
	'Generator',
];

const FIRST_PAGE = 1;
/** Far beyond any real list: the API refuses bigger ones. */
const MAX_PAGE = 10_000;

const cleanType = (value: string) => {
	const type = value.trim().toUpperCase();
	return Object.keys(typeTranslations).includes(type) ? type : '';
};

const cleanPrice = (value: string) => {
	const price = Number(value);
	return value.trim() !== '' && Number.isFinite(price) && price >= 0 ? String(price) : '';
};

/** Known names only, each once and always in the same order: one search has one address. */
const cleanAmenities = (value: string) => {
	const names = value.split(',').map((name) => name.trim());
	return SEARCH_AMENITIES.filter((amenity) => names.includes(amenity)).join(',');
};

const cleanPage = (value: string) =>
	/^\d+$/.test(value) ? Math.min(Math.max(Number(value), FIRST_PAGE), MAX_PAGE) : FIRST_PAGE;

/** The API refuses the whole search because of one bad value, so a bad value is dropped here. */
export const cleanFilters = (filters: SearchFilters): SearchFilters => ({
	city: findCity(filters.city)?.value ?? '',
	...cleanStay(filters),
	type: cleanType(filters.type),
	minDailyRate: cleanPrice(filters.minDailyRate),
	maxDailyRate: cleanPrice(filters.maxDailyRate),
	bedrooms: cleanCount(filters.bedrooms, INPUT_LIMITS.bedrooms),
	amenities: cleanAmenities(filters.amenities),
});

export const readSearch = (params: URLSearchParams): AccommodationSearch => ({
	filters: cleanFilters({
		city: params.get('city') ?? '',
		...readStay(params),
		type: params.get('type') ?? '',
		minDailyRate: params.get('minDailyRate') ?? '',
		maxDailyRate: params.get('maxDailyRate') ?? '',
		bedrooms: params.get('bedrooms') ?? '',
		amenities: params.get('amenities') ?? '',
	}),
	page: cleanPage(params.get('page') ?? ''),
});

/** Keeps what is not about the search, such as advertising marks in a shared link. */
export const writeSearch = (
	{ filters, page }: AccommodationSearch,
	params = new URLSearchParams(),
): URLSearchParams => {
	const next = new URLSearchParams(params);
	const values = { ...filters, page: page > FIRST_PAGE ? String(page) : '' };
	for (const [name, value] of Object.entries(values)) {
		if (value) next.set(name, value);
		else next.delete(name);
	}
	return next;
};

export const searchPath = (filters: SearchFilters): string => {
	const query = writeSearch({ filters, page: FIRST_PAGE }).toString();
	return query ? `/accommodations?${query}` : '/accommodations';
};
