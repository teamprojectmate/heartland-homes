import { afterEach, describe, expect, it, vi } from 'vitest';
import { calcNights, formatDate, formatDay } from './dateCalc';

describe('calcNights', () => {
	it('calculates 1 night correctly', () => {
		expect(calcNights('2026-04-01', '2026-04-02')).toBe(1);
	});

	it('calculates 7 nights correctly', () => {
		expect(calcNights('2026-04-01', '2026-04-08')).toBe(7);
	});

	it('returns 0 for same day', () => {
		expect(calcNights('2026-04-01', '2026-04-01')).toBe(0);
	});

	it('returns 0 for checkout before checkin', () => {
		expect(calcNights('2026-04-05', '2026-04-01')).toBe(0);
	});

	it('rounds up partial days', () => {
		expect(calcNights('2026-04-01T10:00:00', '2026-04-02T08:00:00')).toBe(1);
	});
});

describe('formatDate', () => {
	it('formats ISO date string with short month', () => {
		const result = formatDate('2026-09-15T00:00:00.000Z');
		expect(result).toMatch(/15/);
		expect(result).toMatch(/2026/);
	});

	it('formats simple date string', () => {
		const result = formatDate('2026-12-25');
		expect(result).toMatch(/25/);
		expect(result).toMatch(/2026/);
	});

	it('formats Date object', () => {
		const result = formatDate(new Date('2026-01-01'));
		expect(result).toMatch(/2026/);
	});

	it('returns dash for null', () => {
		expect(formatDate(null)).toBe('—');
	});

	it('returns dash for undefined', () => {
		expect(formatDate(undefined)).toBe('—');
	});

	it('returns dash for empty string', () => {
		expect(formatDate('')).toBe('—');
	});

	it('returns dash for invalid date string', () => {
		expect(formatDate('not-a-date')).toBe('—');
	});
});

describe.each([
	['America/New_York', 240],
	['Europe/Kyiv', -120],
	['Asia/Tokyo', -540],
])('days in %s', (timeZone, offset) => {
	afterEach(() => vi.unstubAllEnvs());

	it.each(['2027-03-28T00:00:00.000Z', '2027-03-28'])('%s is the same day', (day) => {
		vi.stubEnv('TZ', timeZone);
		expect(new Date(day).getTimezoneOffset()).toBe(offset);
		expect(formatDay(day)).toBe('28 Mar 2027');
	});
});

it('a moment is shown as the day of the visitor', () => {
	vi.stubEnv('TZ', 'America/New_York');
	expect(formatDate('2027-03-28T00:00:00.000Z')).toBe('27 Mar 2027');
	vi.stubEnv('TZ', 'Asia/Tokyo');
	expect(formatDate('2027-03-27T20:00:00.000Z')).toBe('28 Mar 2027');
	vi.unstubAllEnvs();
});

it.each([null, undefined, '', 'not-a-day'])('formatDay shows a dash for %s', (day) => {
	expect(formatDay(day)).toBe('—');
});
