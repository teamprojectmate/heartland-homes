import { Prisma } from '@prisma/client';
import { moneyAsNumber, stayTotal, toKopiykas } from './money';

const total = (nights: number, dailyRate: string) =>
	stayTotal(
		new Date('2027-06-01'),
		new Date(Date.UTC(2027, 5, 1 + nights)),
		new Prisma.Decimal(dailyRate),
	);

describe('stayTotal', () => {
	it.each([
		[3, '199.99', '599.97', 59997],
		[3, '0.1', '0.3', 30],
		[60, '100000', '6000000', 600000000],
	])('%i nights for %s', (nights, dailyRate, expected, kopiykas) => {
		expect(total(nights, dailyRate).toString()).toBe(expected);
		expect(toKopiykas(total(nights, dailyRate))).toBe(kopiykas);
	});
});

describe('moneyAsNumber', () => {
	it('writes money as a number at every level and does not touch the rest', () => {
		const body = {
			amount: new Prisma.Decimal('599.97'),
			list: [{ dailyRate: new Prisma.Decimal(200) }],
			day: new Date('2027-03-27'),
			city: '100.50',
			totalPrice: null,
		};

		expect(JSON.stringify(body, moneyAsNumber)).toBe(
			'{"amount":599.97,"list":[{"dailyRate":200}],"day":"2027-03-27T00:00:00.000Z","city":"100.50","totalPrice":null}',
		);
	});
});
