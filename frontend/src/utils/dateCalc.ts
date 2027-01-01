import i18n from '../i18n';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

const LOCALE_MAP: Record<string, string> = { en: 'en-GB', uk: 'uk-UA' };

export const calcNights = (checkIn: string, checkOut: string): number => {
	const start = new Date(checkIn);
	const end = new Date(checkOut);
	return Math.max(0, Math.ceil((end.getTime() - start.getTime()) / MS_PER_DAY));
};

const format = (
	date: string | Date | null | undefined,
	options?: Intl.DateTimeFormatOptions,
): string => {
	if (!date) return '—';
	const d = typeof date === 'string' ? new Date(date) : date;
	if (Number.isNaN(d.getTime())) return '—';

	const locale = LOCALE_MAP[i18n.language] || 'en-GB';
	return d.toLocaleDateString(locale, {
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		...options,
	});
};

/** A moment, such as the time of a payment: the day it was for the visitor. */
export const formatDate = (moment: string | Date | null | undefined): string => format(moment);

/** A moment of the near future, such as the end of the time to pay, on the clock of the visitor. It stays on one line. */
export const formatDayAndTime = (moment: Date): string =>
	format(moment, { year: undefined, hour: '2-digit', minute: '2-digit' }).replace(/ /g, '\u00a0');

/** A calendar day, such as a check-in. It comes as midnight UTC and is the same day in every time zone. */
export const formatDay = (day: string | null | undefined): string =>
	format(day, { timeZone: 'UTC' });

/** The days of a stay. A line may break only between them. */
export const formatStay = (checkIn: string, checkOut: string): string =>
	[checkIn, checkOut].map((day) => formatDay(day).replace(/ /g, '\u00a0')).join('\u00a0– ');
