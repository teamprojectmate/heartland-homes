import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanChoice, cleanStay, guestsFrom, listingPath } from './stay';

it.each([
	[null, 1],
	['', 1],
	['0', 1],
	['1', 1],
	['3', 3],
	['4', 4],
	['5', 4],
	['9'.repeat(400), 4],
	['-2', 1],
	['2.5', 1],
	['1e1', 1],
	['abc', 1],
])('guests=%s for a listing that takes 4: %i', (value, expected) => {
	expect(guestsFrom(value, 4)).toBe(expected);
});

describe('dates of an address', () => {
	const now = new Date('2027-01-10T10:00:00Z');
	const clean = (checkIn: string, checkOut: string, at = now) => {
		const stay = cleanStay({ checkIn, checkOut, guests: '' }, at);
		return [stay.checkIn, stay.checkOut];
	};

	it.each([
		['today, one night', '2027-01-10', '2027-01-11'],
		['60 nights', '2027-02-01', '2027-04-02'],
		['365 days ahead', '2028-01-10', '2028-01-12'],
		['29 February of a leap year', '2028-01-05', '2028-02-29'],
	])('stay: %s', (_, checkIn, checkOut) => {
		expect(clean(checkIn, checkOut)).toEqual([checkIn, checkOut]);
	});

	it.each([
		['yesterday', '2027-01-09', '2027-01-12'],
		['30 February', '2027-02-28', '2027-02-30'],
		['only check-in', '2027-02-01', ''],
		['only check-out', '', '2027-02-01'],
		['the same day', '2027-02-01', '2027-02-01'],
		['check-out before check-in', '2027-02-03', '2027-02-01'],
		['61 nights', '2027-02-01', '2027-04-03'],
		['366 days ahead', '2028-01-11', '2028-01-12'],
		['another way of writing', '01.02.2027', '03.02.2027'],
		['a day with time', '2027-02-01T00:00', '2027-02-03T00:00'],
		['text', 'abc', 'def'],
	])('go, both of them: %s', (_, checkIn, checkOut) => {
		expect(clean(checkIn, checkOut)).toEqual(['', '']);
	});

	it('are counted from the day in Kyiv', () => {
		// 22:30 UTC on 10 January is already 11 January in Kyiv
		const late = new Date('2027-01-10T22:30:00Z');
		expect(clean('2027-01-10', '2027-01-12', late)).toEqual(['', '']);
		expect(clean('2027-01-11', '2027-01-12', late)).toEqual(['2027-01-11', '2027-01-12']);
	});
});

describe('the link to a listing', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-10T10:00:00Z') });
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it.each([
		['', '/accommodations/7'],
		['city=Lviv&page=2&type=HOTEL', '/accommodations/7'],
		[
			'city=Lviv&checkIn=2027-02-01&checkOut=2027-02-04&guests=2',
			'/accommodations/7?checkIn=2027-02-01&checkOut=2027-02-04&guests=2',
		],
		['checkIn=2026-02-01&checkOut=2026-02-04&guests=3', '/accommodations/7?guests=3'],
	])('from "%s" is %s', (address, path) => {
		expect(listingPath(7, new URLSearchParams(address))).toBe(path);
	});
});

describe('a booking form', () => {
	const now = new Date('2027-01-10T10:00:00Z');
	it.each([
		['keeps a check-in that waits for its check-out', '2027-02-01', '', '2027-02-01', ''],
		['keeps both', '2027-02-01', '2027-02-03', '2027-02-01', '2027-02-03'],
		['drops a check-in in the past', '2027-01-09', '', '', ''],
		['drops a check-in too far ahead', '2028-01-11', '', '', ''],
		['drops a check-in that is not a day', '2027-02-30', '', '', ''],
		['drops both with a wrong check-out', '2027-02-03', '2027-02-01', '', ''],
		['drops a check-out alone', '', '2027-02-03', '', ''],
	])('%s', (_, checkIn, checkOut, keptIn, keptOut) => {
		expect(cleanChoice({ checkIn, checkOut, guests: '2' }, now)).toEqual({
			checkIn: keptIn,
			checkOut: keptOut,
			guests: '2',
		});
	});
});
