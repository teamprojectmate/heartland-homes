import type { TransformFnParams } from 'class-transformer';

/** Trims strings and leaves other values untouched, so class-validator reports them as a 400 instead of a TypeError (500). */
export const trimString = ({ value }: TransformFnParams): unknown =>
	typeof value === 'string' ? value.trim() : value;

/**
 * `trimString` for every item of a list. Half of an emoji becomes \ufffd: Prisma does this itself
 * for a single text, but inside a list it fails with a 500.
 */
export const trimStrings = ({ value }: TransformFnParams): unknown =>
	Array.isArray(value)
		? value.map((item: unknown) =>
				typeof item === 'string' ? item.trim().replace(/\p{Surrogate}/gu, '\ufffd') : item,
			)
		: value;

/** `a,b` in an address is a list. A parameter that is repeated or nested is refused: `null` is not a list. */
export const listFromText = ({ value }: TransformFnParams): unknown =>
	typeof value === 'string' ? value.split(',').map((item) => item.trim()) : null;

/**
 * The forms send numbers as texts. An empty one means "no value"; what is not a number stays as it came,
 * and the validator refuses it.
 */
export const formNumber = ({ value }: TransformFnParams): unknown => {
	if (typeof value !== 'string') {
		return value;
	}
	const text = value.trim();
	const number = Number(text);
	if (text === '') {
		return null;
	}
	return Number.isNaN(number) ? value : number;
};

/** Same as `trimString`, plus lower-case — for e-mail addresses. */
export const normalizeEmail = ({ value }: TransformFnParams): unknown =>
	typeof value === 'string' ? value.trim().toLowerCase() : value;
