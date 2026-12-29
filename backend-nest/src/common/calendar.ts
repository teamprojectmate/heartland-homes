export const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 1000 * 60 * 60 * 24;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Days are kept as midnight UTC, the way the database gives them back. */
export function parseDay(value: string): Date | undefined {
	if (!DAY_PATTERN.test(value)) {
		return undefined;
	}
	const day = new Date(`${value}T00:00:00.000Z`);
	// 30 February does not fail, it silently becomes 2 March
	const exists = !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
	return exists ? day : undefined;
}

/** The calendar day in Kyiv at this moment. */
export const kyivDay = (now: Date): Date =>
	new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(now));

export const addDays = (day: Date, days: number): Date =>
	new Date(day.getTime() + days * MS_PER_DAY);

export const nightsBetween = (checkIn: Date, checkOut: Date): number =>
	(checkOut.getTime() - checkIn.getTime()) / MS_PER_DAY;
