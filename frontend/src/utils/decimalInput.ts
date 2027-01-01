const DECIMAL = /^-?\d+(\.\d+)?$/;

/** People write «2 600,50» as well as «2600.50». */
const plain = (text: string): string => text.replace(/\s/g, '').replace(',', '.');

/** `null`: not a number, or nothing is typed. */
export const readDecimal = (text: string): number | null =>
	DECIMAL.test(plain(text)) ? Number(plain(text)) : null;

/** Counted as typed: «2,600» can mean 2600, and must not quietly become 2.6. */
export const decimalPlaces = (text: string): number => plain(text).split('.')[1]?.length ?? 0;

/** A saved number for a field: with a comma in Ukrainian. */
export const decimalText = (number: number, lang: string): string =>
	lang === 'uk' ? String(number).replace('.', ',') : String(number);
