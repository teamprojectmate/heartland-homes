import { afterEach, describe, expect, it } from 'vitest';
import i18n from '../i18n';
import { formatMoney } from './formatMoney';

const show = async (language: string, amount: Parameters<typeof formatMoney>[0]) => {
	await i18n.changeLanguage(language);
	return formatMoney(amount);
};

afterEach(async () => {
	await i18n.changeLanguage('en');
});

describe('formatMoney', () => {
	// The spaces are written as "_" here: they must be no-break ones, or a price splits over two lines.
	it.each([
		[1500, '1_500_UAH', '1_500_грн'],
		[1234567, '1_234_567_UAH', '1_234_567_грн'],
		[199.5, '199.50_UAH', '199,50_грн'],
		[1500.25, '1_500.25_UAH', '1_500,25_грн'],
		[0.1 + 0.2, '0.30_UAH', '0,30_грн'],
		[1999.999, '2_000_UAH', '2_000_грн'],
		[0, '0_UAH', '0_грн'],
		['1500', '1_500_UAH', '1_500_грн'],
		['1500.00', '1_500_UAH', '1_500_грн'],
		['199.50', '199.50_UAH', '199,50_грн'],
	])('%s', async (amount, en, uk) => {
		expect(await show('en', amount)).toBe(en.replace(/_/g, '\u00a0'));
		expect(await show('uk', amount)).toBe(uk.replace(/_/g, '\u00a0'));
	});

	it.each([null, undefined, '', 'abc', Number.NaN, Number.POSITIVE_INFINITY])(
		'%s is a dash without a currency',
		async (amount) => {
			expect(await show('en', amount)).toBe('—');
			expect(await show('uk', amount)).toBe('—');
		},
	);
});
