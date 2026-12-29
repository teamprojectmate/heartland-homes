import { Prisma } from '@prisma/client';
import { nightsBetween } from './calendar';

export const CURRENCY = 'UAH';
export const MAX_DAILY_RATE = 100_000;
export const MONEY_DECIMAL_PLACES = 2;
const KOPIYKAS_IN_HRYVNIA = 100;

export const stayTotal = (
	checkIn: Date,
	checkOut: Date,
	dailyRate: Prisma.Decimal,
): Prisma.Decimal => dailyRate.mul(nightsBetween(checkIn, checkOut));

/** Stripe takes whole kopiykas. */
export const toKopiykas = (amount: Prisma.Decimal): number =>
	amount.mul(KOPIYKAS_IN_HRYVNIA).toNumber();

/**
 * A replacer for `JSON.stringify`: money leaves the API as a number.
 * `value` is already a text here, because Decimal has its own `toJSON`; the original is in `this`.
 */
export function moneyAsNumber(this: Record<string, unknown>, key: string, value: unknown): unknown {
	const original = this[key];
	return Prisma.Decimal.isDecimal(original) ? original.toNumber() : value;
}
