import { seedListings } from '../../prisma/seed-listings';
import { findFreeStay, PRACTICE_GUESTS } from './practice-rows';

const day = (date: string) => new Date(date);
const stay = (accommodationId: number, from: string, to: string) => ({
	accommodationId,
	checkInDate: day(from),
	checkOutDate: day(to),
});
const TODAY = day('2027-01-10');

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

	it('goes to the next listing when the first one is booked for years', () => {
		const taken = [stay(1, '2027-01-01', '2099-01-01')];
		expect(findFreeStay([1, 2], taken, TODAY, 7)).toEqual(stay(2, '2027-01-17', '2027-01-20'));
	});

	it('finds nothing when everything is booked', () => {
		const taken = [stay(1, '2027-01-01', '2099-01-01')];
		expect(findFreeStay([1], taken, TODAY, 7)).toBeUndefined();
	});
});

it('the guests of a practice booking fit in every listing of the demo', () => {
	for (const { name, maxGuests } of seedListings) {
		expect([name, maxGuests >= PRACTICE_GUESTS]).toEqual([name, true]);
	}
});
