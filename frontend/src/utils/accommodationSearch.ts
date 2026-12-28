import { findCity, typeTranslations } from './translations';

export type SearchFilters = {
	city: string;
	type: string;
	minDailyRate: string;
	maxDailyRate: string;
};

/** Pages are counted from 1, as the visitor sees them. */
export type AccommodationSearch = { filters: SearchFilters; page: number };

export const NO_FILTERS: SearchFilters = {
	city: '',
	type: '',
	minDailyRate: '',
	maxDailyRate: '',
};

const FIRST_PAGE = 1;
/** Far beyond any real list: the API cannot count to a page of twenty digits. */
const MAX_PAGE = 1_000_000;

const cleanType = (value: string) => {
	const type = value.trim().toUpperCase();
	return Object.keys(typeTranslations).includes(type) ? type : '';
};

const cleanPrice = (value: string) => {
	const price = Number(value);
	return value.trim() !== '' && Number.isFinite(price) && price >= 0 ? String(price) : '';
};

const cleanPage = (value: string) =>
	/^\d+$/.test(value) ? Math.min(Math.max(Number(value), FIRST_PAGE), MAX_PAGE) : FIRST_PAGE;

/** The API refuses the whole search because of one bad value, so a bad value is dropped here. */
export const cleanFilters = (filters: SearchFilters): SearchFilters => ({
	city: findCity(filters.city)?.value ?? '',
	type: cleanType(filters.type),
	minDailyRate: cleanPrice(filters.minDailyRate),
	maxDailyRate: cleanPrice(filters.maxDailyRate),
});

export const readSearch = (params: URLSearchParams): AccommodationSearch => ({
	filters: cleanFilters({
		city: params.get('city') ?? '',
		type: params.get('type') ?? '',
		minDailyRate: params.get('minDailyRate') ?? '',
		maxDailyRate: params.get('maxDailyRate') ?? '',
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
