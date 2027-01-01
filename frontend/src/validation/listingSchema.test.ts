import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import i18n from '../i18n';
import type { Accommodation } from '../types';
import { startOf } from '../utils/listingForm';
import { listingSchema, MAX_DAILY_RATE, MAX_PHOTOS } from './listingSchema';

const start = startOf(undefined, i18n.t, 'en');
const LISTING = {
	...start.form,
	name: 'House',
	city: 'Kyiv',
	dailyRate: '100',
	maxGuests: '2',
	amenities: ['WiFi'],
};
const errorsOf = (changed: object, from = start) =>
	listingSchema(from)
		.safeParse({ ...LISTING, ...changed })
		.error?.issues.map(({ path, message }) => `${path.join('.')} ${message}`) ?? [];

const text = (length: number) => 'ж'.repeat(length);
const list = (length: number) => Array.from({ length }, (_, i) => `a${i}`).join();
const photos = (...urls: string[]) => ({ photos: urls.map((url) => ({ url })) });
const long = (length: number) => 'https://a.b/'.padEnd(length, 'c');

it('the least that a listing needs', () => {
	expect(errorsOf({})).toEqual([]);
	expect(errorsOf(start.form)).toEqual([
		'name validation.nameRequired',
		'dailyRate validation.dailyRateRequired',
		'maxGuests validation.guestsRequired',
		'city validation.cityRequired',
		'amenities validation.amenitiesRequired',
	]);
});

describe.each<[string, string, object[], object[]]>([
	['name', 'nameRequired', [{ name: ' a ' }], [{ name: '  ' }]],
	[
		'name',
		'nameMax',
		[{ name: text(120) }, { name: '😀'.repeat(120) }, { name: '❤️'.repeat(120) }],
		[{ name: text(121) }, { name: '😀'.repeat(121) }],
	],
	['nameUk', 'nameMax', [{ nameUk: '' }, { nameUk: text(120) }], [{ nameUk: text(121) }]],
	['type', 'typeRequired', [{ type: 'COTTAGE' }], [{ type: '' }]],
	['dailyRate', 'dailyRateRequired', [], [{ dailyRate: ' ' }]],
	['dailyRate', 'notNumber', [], [{ dailyRate: 'abc' }, { dailyRate: '1e5' }]],
	[
		'dailyRate',
		'dailyRatePositive',
		[{ dailyRate: '0,01' }],
		[{ dailyRate: '0' }, { dailyRate: '-5' }],
	],
	['dailyRate', 'dailyRateMax', [{ dailyRate: '100 000' }], [{ dailyRate: '100000.01' }]],
	[
		'dailyRate',
		'decimalsMax',
		[{ dailyRate: '2 600,50' }, { dailyRate: '199.99' }],
		[{ dailyRate: '2 600,505' }, { dailyRate: '2,600' }],
	],
	['area', 'notNumber', [{ area: '' }, { area: '37,5' }], [{ area: '55m²' }]],
	['area', 'areaRange', [{ area: '100000' }], [{ area: '0' }, { area: '100001' }, { area: '-1' }]],
	['area', 'decimalsMax', [], [{ area: '37.555' }]],
	[
		'bedrooms',
		'countRange',
		[{ bedrooms: '' }, { bedrooms: '50' }],
		[{ bedrooms: '0' }, { bedrooms: '51' }, { bedrooms: '1,5' }, { bedrooms: 'two' }],
	],
	['maxGuests', 'guestsRequired', [], [{ maxGuests: '' }]],
	[
		'maxGuests',
		'countRange',
		[{ maxGuests: '1' }, { maxGuests: '50' }],
		[{ maxGuests: '0' }, { maxGuests: '51' }],
	],
	['city', 'cityRequired', [], [{ city: '' }]],
	['location', 'addressMax', [{ location: text(200) }], [{ location: text(201) }]],
	['locationUk', 'addressMax', [{ locationUk: text(200) }], [{ locationUk: text(201) }]],
	[
		'latitude',
		'latitudeRange',
		[
			{ latitude: '-90', longitude: '0' },
			{ latitude: '50,45', longitude: '0' },
		],
		[
			{ latitude: '90.01', longitude: '0' },
			{ latitude: '12abc', longitude: '0' },
			{ latitude: ' ', longitude: '30' },
		],
	],
	[
		'longitude',
		'longitudeRange',
		[{ latitude: '0', longitude: '180' }],
		[
			{ latitude: '0', longitude: '-180.01' },
			{ latitude: '0', longitude: 'Infinity' },
			{ latitude: '50', longitude: '' },
		],
	],
	[
		'amenities',
		'amenitiesRequired',
		[{ amenities: [], otherAmenities: ',a,' }],
		[{ amenities: [], otherAmenities: ' , ,' }],
	],
	[
		'otherAmenities',
		'amenitiesMax',
		[{ otherAmenities: list(29) }],
		[{ otherAmenities: list(30) }],
	],
	[
		'otherAmenities',
		'amenityMax',
		[{ otherAmenities: `a, ${text(50)}` }],
		[{ otherAmenities: text(51) }],
	],
	['description', 'descriptionMax', [{ description: text(1000) }], [{ description: text(1001) }]],
	[
		'descriptionUk',
		'descriptionMax',
		[{ descriptionUk: text(1000) }],
		[{ descriptionUk: text(1001) }],
	],
	[
		'photos.0.url',
		'imageHttps',
		[photos(), photos(''), photos(' HTTPS://example.com/a.jpg?w=1 ')],
		[
			'http://example.com/a.jpg',
			'example.com/a.jpg',
			'https://',
			'https:///a.jpg',
			'https://example.com/a b.jpg',
			'javascript:alert(1)//https://example.com',
		].map((url) => photos(url)),
	],
	['photos.1.url', 'imageMax', [photos('', long(2048))], [photos('', long(2049))]],
	[
		'photos.2.url',
		'photoTwice',
		[photos('', '', long(20))],
		[photos(long(20), '', ` ${long(20)}`)],
	],
])('%s: %s', (path, reason, good, bad) => {
	it('takes what is good, and says only this about what is bad', () => {
		for (const values of good) expect(errorsOf(values)).toEqual([]);
		for (const values of bad) expect(errorsOf(values)).toEqual([`${path} validation.${reason}`]);
		for (const lng of ['en', 'uk'])
			expect(i18n.exists(`validation.${reason}`, { lng, fallbackLng: [] })).toBe(true);
	});
});

it('a saved name with commas counts as one amenity while nobody touches it', () => {
	const saved = { ...LISTING, amenities: [list(20), list(15)] } as unknown as Accommodation;
	const opened = startOf(saved, i18n.t, 'en');
	const { amenities, otherAmenities } = opened.form;
	expect(errorsOf({ amenities, otherAmenities }, opened)).toEqual(
		// Each of them is longer than 50 letters: the API would not have saved it
		['otherAmenities validation.amenityMax'],
	);
});

it('the highest price and the number of photos are those of the API', () => {
	const code = readFileSync('../backend-nest/src/common/money.ts', 'utf8');
	expect(code).toContain(
		`MAX_DAILY_RATE = ${MAX_DAILY_RATE.toLocaleString('en').replace(',', '_')};`,
	);
	expect(MAX_PHOTOS).toBe(8);
	expect(errorsOf(photos(...Array(9).fill('')))).toHaveLength(1);
});
