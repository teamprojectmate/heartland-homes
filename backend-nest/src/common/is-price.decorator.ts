import { Prisma } from '@prisma/client';
import { ValidateBy } from 'class-validator';
import { MAX_DAILY_RATE, MONEY_DECIMAL_PLACES } from './money';

const isPrice = (value: unknown): boolean =>
	typeof value === 'number' &&
	value > 0 &&
	value <= MAX_DAILY_RATE &&
	new Prisma.Decimal(value).decimalPlaces() <= MONEY_DECIMAL_PLACES;

/** Not `IsNumber({ maxDecimalPlaces })`: it throws on numbers like 1e-7, and the answer would be a 500. */
export const IsPrice = (): PropertyDecorator =>
	ValidateBy({
		name: 'isPrice',
		validator: {
			validate: isPrice,
			defaultMessage: () =>
				`$property must be above 0, at most ${MAX_DAILY_RATE}, with at most ${MONEY_DECIMAL_PLACES} digits after the point`,
		},
	});
