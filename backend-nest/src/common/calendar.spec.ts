import { addDays, kyivDay, nightsBetween, parseDay } from './calendar';

const day = (date: string) => new Date(date);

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

describe('parseDay', () => {
	it.each(['2027-01-10', '2028-02-29', '2027-12-31'])('reads %s as midnight UTC', (value) => {
		expect(parseDay(value)).toEqual(day(`${value}T00:00:00.000Z`));
	});

	it.each([
		['30 February', '2027-02-30'],
		['29 February of an ordinary year', '2027-02-29'],
		['month 13', '2027-13-01'],
		['a day with a time', '2027-01-10T00:00:00.000Z'],
		['a day without zeros', '2027-1-1'],
		['a space at the end', '2027-01-10 '],
		['an empty text', ''],
	])('refuses %s', (_name, value) => {
		expect(parseDay(value)).toBeUndefined();
	});
});

describe('nightsBetween', () => {
	it.each([
		['the night of the clock change in March', '2027-03-27', '2027-03-29', 2],
		['the night of the clock change in October', '2027-10-30', '2027-11-01', 2],
		['29 February', '2028-02-28', '2028-03-01', 2],
		['New Year', '2027-12-31', '2028-01-01', 1],
	])('counts whole nights over %s', (_name, from, to, nights) => {
		expect(nightsBetween(day(from), day(to))).toBe(nights);
		expect(addDays(day(from), nights)).toEqual(day(to));
	});
});
