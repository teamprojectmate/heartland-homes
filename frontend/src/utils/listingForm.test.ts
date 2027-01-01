import { describe, expect, it } from 'vitest';
import i18n from '../i18n';
import type { Accommodation } from '../types';
import { decimalPlaces, readDecimal } from './decimalInput';
import { amenitiesOf, payloadOf, startOf } from './listingForm';

const SAVED = {
	id: 7,
	name: 'Podil View',
	nameUk: 'Поділ',
	type: 'COTTAGE',
	city: 'Kyiv',
	location: 'Main St, 1',
	locationUk: 'вул. Головна, 1',
	latitude: 0,
	longitude: -30.5,
	size: '37.5m²',
	bedrooms: 1,
	maxGuests: 2,
	dailyRate: 2600.5,
	amenities: ['WiFi', 'Table, chairs', 'Kitchen', 'River View'],
	image: 'https://a.b/1.jpg',
	images: ['https://a.b/2.jpg', 'https://a.b/3.jpg'],
	description: 'A flat',
	descriptionUk: 'Квартира',
} as unknown as Accommodation;

const open = (changed: object = {}, lang = 'en') =>
	startOf({ ...SAVED, ...changed }, i18n.getFixedT(lang), lang);

describe('numbers that people type', () => {
	it.each([
		['37,5', 37.5],
		['2 600,50', 2600.5],
		['2\u00a0600.5', 2600.5],
		['-30.5', -30.5],
		['0', 0],
		['', null],
		['abc', null],
		['12abc', null],
		['1e5', null],
		['2,600.50', null],
		['.5', null],
	])('«%s» is %s', (text, number) => {
		expect(readDecimal(text)).toBe(number);
	});

	it('digits after the point are counted as typed', () => {
		expect(['2,600', '2.60', '2'].map(decimalPlaces)).toEqual([3, 2, 0]);
	});
});

describe('a saved listing in the form', () => {
	it.each(['en', 'uk'])('comes back the same when nothing is touched: %s', (lang) => {
		const start = open({}, lang);
		const { id, ...fields } = SAVED;
		expect(payloadOf(start.form, start)).toEqual(fields);
	});

	it('shows numbers with a comma in Ukrainian', () => {
		expect(open({}, 'uk').form).toMatchObject({ area: '37,5', dailyRate: '2600,5' });
		expect(open({}, 'en').form).toMatchObject({ area: '37.5', dailyRate: '2600.5' });
	});

	it('has empty fields for what is not known, and saves them as empty', () => {
		const start = open({
			nameUk: null,
			location: null,
			locationUk: null,
			latitude: null,
			longitude: null,
			size: null,
			bedrooms: null,
			image: null,
			images: [],
			description: null,
			descriptionUk: null,
		});
		expect(Object.values(start.form)).not.toContain('null');
		expect(payloadOf(start.form, start)).toMatchObject({
			nameUk: null,
			location: null,
			latitude: null,
			longitude: null,
			size: null,
			bedrooms: null,
			image: null,
			images: [],
			description: null,
		});
	});

	it('the dash that the old form saved is an empty area', () => {
		const start = open({ size: '—' });
		expect(start).toMatchObject({ areaText: null, form: { area: '' } });
		expect(payloadOf(start.form, start).size).toBeNull();
	});

	it.each(['55 кв. м, 2 поверхи', '3', 'big'])('the area «%s» is told and kept', (size) => {
		const start = open({ size });
		expect(start).toMatchObject({ areaText: size, form: { area: '' } });
		expect(payloadOf(start.form, start).size).toBe(size);
		expect(payloadOf({ ...start.form, area: '60,5' }, start).size).toBe('60.5m²');
	});

	it('an area can be taken away', () => {
		const start = open();
		expect(payloadOf({ ...start.form, area: '' }, start).size).toBeNull();
	});

	it('the city gets the name that the search knows, an unknown one stays', () => {
		expect(open({ city: 'київ' }).form.city).toBe('Kyiv');
		expect(open({ city: 'Uzhhorod' }).form.city).toBe('Uzhhorod');
	});

	it('the photos: the first is the cover, empty rows are left out', () => {
		const start = open();
		const photos = [{ url: ' ' }, { url: ' https://a.b/3.jpg ' }, { url: 'https://a.b/1.jpg' }];
		expect(payloadOf({ ...start.form, photos }, start)).toMatchObject({
			image: 'https://a.b/3.jpg',
			images: ['https://a.b/1.jpg'],
		});
	});
});

describe('amenities', () => {
	it('only the exact ones are boxes: «Shared Kitchen» is not «Kitchen»', () => {
		const { form } = open({ amenities: ['Shared Kitchen', 'wi-fi', 'Паркінг під вікном'] });
		expect(form.amenities).toEqual(['WiFi']);
		expect(form.otherAmenities).toBe('Shared Kitchen, Паркінг під вікном');
	});

	it('the others are shown in the language of the page and keep their saved names', () => {
		const start = open({}, 'uk');
		expect(start.form.otherAmenities).toBe('Table, chairs, Вид на річку');
		const otherAmenities = 'Вид на річку, Сауна';
		expect(amenitiesOf({ ...start.form, otherAmenities }, start)).toEqual([
			'WiFi',
			'Kitchen',
			'River View',
			'Сауна',
		]);
	});

	it('a box changes only itself: the name with a comma stays whole', () => {
		const start = open();
		const amenities = ['Kitchen', 'Parking'];
		expect(amenitiesOf({ ...start.form, amenities }, start)).toEqual([
			'Table, chairs',
			'Kitchen',
			'River View',
			'Parking',
		]);
	});

	it('a typed name that has a box is saved as the search knows it, and once', () => {
		const start = open({ amenities: [] });
		expect(
			amenitiesOf({ amenities: ['WiFi'], otherAmenities: 'вайфай, парковка, Sauna, Sauna' }, start),
		).toEqual(['WiFi', 'Parking', 'Sauna']);
	});
});
