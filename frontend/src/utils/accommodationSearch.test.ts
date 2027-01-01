import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	NO_FILTERS,
	readSearch,
	SEARCH_AMENITIES,
	searchPath,
	writeSearch,
} from './accommodationSearch';

const read = (query: string) => readSearch(new URLSearchParams(query));

describe('reading the address', () => {
	it('takes every filter and the page', () => {
		expect(
			read(
				'city=Lviv&type=COTTAGE&minDailyRate=100&maxDailyRate=99.5&guests=4&bedrooms=2&amenities=Shelter,Parking&page=3',
			),
		).toEqual({
			filters: {
				...NO_FILTERS,
				city: 'Lviv',
				type: 'COTTAGE',
				minDailyRate: '100',
				maxDailyRate: '99.5',
				guests: '4',
				bedrooms: '2',
				amenities: 'Parking,Shelter',
			},
			page: 3,
		});
	});

	it.each([
		'city=Atlantis',
		'city=null',
		'type=XYZ',
		'type=constructor',
		'minDailyRate=abc',
		'minDailyRate=-1',
		'maxDailyRate=Infinity',
		'maxDailyRate=%20',
		'guests=0',
		'guests=51',
		'guests=2.5',
		'guests=abc',
		'guests=1e1',
		'bedrooms=0',
		'bedrooms=51',
		'amenities=',
		'amenities=,',
		'amenities=Sauna',
		'amenities=Shared%20Kitchen',
		'amenities[]=Pool',
		'page=0',
		'page=-1',
		'page=abc',
		'page=1.5',
		'page=',
	])('drops the bad value %s', (query) => {
		expect(read(query)).toEqual({ filters: NO_FILTERS, page: 1 });
	});

	it.each(['Львів', 'львів', 'lviv', ' Lviv '])('understands the city "%s"', (city) => {
		expect(readSearch(new URLSearchParams({ city })).filters.city).toBe('Lviv');
	});

	it('keeps the known amenities, each once and in one order', () => {
		expect(
			read('amenities=Generator,Sauna,WiFi,Generator,, Air Conditioning').filters.amenities,
		).toBe('WiFi,Air Conditioning,Generator');
	});

	it.each(SEARCH_AMENITIES)('names %s as the listings do: the API compares exactly', (amenity) => {
		const listings = readFileSync('../backend-nest/prisma/seed-listings.ts', 'utf8');
		expect(listings).toContain(`'${amenity}'`);
	});

	it('keeps a page of twenty digits within what the API can count', () => {
		expect(read('page=99999999999999999999').page).toBe(10_000);
	});
});

describe('writing the address', () => {
	it('leaves out empty filters and the first page', () => {
		expect(searchPath({ ...NO_FILTERS, city: 'Lviv' })).toBe('/accommodations?city=Lviv');
		expect(searchPath(NO_FILTERS)).toBe('/accommodations');
	});

	it('keeps what is not about the search', () => {
		const params = new URLSearchParams('utm_source=cv&type=XYZ&page=2');
		expect(writeSearch({ filters: NO_FILTERS, page: 1 }, params).toString()).toBe('utm_source=cv');
	});
});
