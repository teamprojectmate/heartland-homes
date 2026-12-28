import { findFreeStay, kyivDay } from './practice-rows';

const day = (date: string) => new Date(date);
const stay = (accommodationId: number, from: string, to: string) => ({
	accommodationId,
	checkInDate: day(from),
	checkOutDate: day(to),
});
const TODAY = day('2027-01-10');

describe('kyivDay', () => {
	it.each([
		['winter, a minute before midnight in Kyiv', '2027-01-10T21:59:00Z', '2027-01-10'],
		['winter, midnight in Kyiv', '2027-01-10T22:00:00Z', '2027-01-11'],
		['summer, a minute before midnight in Kyiv', '2027-07-10T20:59:00Z', '2027-07-10'],
		['summer, midnight in Kyiv', '2027-07-10T21:00:00Z', '2027-07-11'],
	])('%s', (_name, now, expected) => {
		expect(kyivDay(day(now))).toEqual(day(expected));
	});
});

describe('findFreeStay', () => {
	it('takes the first day when nothing is booked', () => {
		expect(findFreeStay([1], [], TODAY, 7)).toEqual(stay(1, '2027-01-17', '2027-01-20'));
	});

	it('moves behind a booking and may start on the day it ends', () => {
		const taken = [stay(1, '2027-01-19', '2027-01-22')];
		expect(findFreeStay([1], taken, TODAY, 7)).toEqual(stay(1, '2027-01-22', '2027-01-25'));
	});

	it('may end on the day when the next booking starts', () => {
		const taken = [stay(1, '2027-01-20', '2027-01-22')];
		expect(findFreeStay([1], taken, TODAY, 7)).toEqual(stay(1, '2027-01-17', '2027-01-20'));
	});

	it('moves back in time for a completed stay', () => {
		const taken = [stay(1, '2026-12-28', '2026-12-30')];
		expect(findFreeStay([1], taken, TODAY, -14)).toEqual(stay(1, '2026-12-25', '2026-12-28'));
	});

	it('goes to the next listing when the first one is booked for years', () => {
		const taken = [stay(1, '2027-01-01', '2099-01-01')];
		expect(findFreeStay([1, 2], taken, TODAY, 7)).toEqual(stay(2, '2027-01-17', '2027-01-20'));
	});

	it('finds nothing when everything is booked', () => {
		const taken = [stay(1, '2027-01-01', '2099-01-01')];
		expect(findFreeStay([1], taken, TODAY, 7)).toBeUndefined();
	});
});
