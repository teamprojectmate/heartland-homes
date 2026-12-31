import '../i18n';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import FAQ from '../pages/Info/FAQ';
import CancellationRule from './CancellationRule';

const originalTz = process.env.TZ;

beforeEach(() => {
	// In Kyiv it is already 11 March
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-10T22:30:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
	process.env.TZ = originalTz;
});

it.each([
	['no dates', '', 'Free cancellation until the day before check-in.'],
	['check-in today in Kyiv', '2027-03-11', 'This booking cannot be canceled: check-in is today.'],
	['check-in tomorrow', '2027-03-12', 'Free cancellation until 11 Mar 2027, inclusive.'],
	['the first day of a month', '2027-04-01', 'Free cancellation until 31 Mar 2027, inclusive.'],
])('says the rule in every time zone: %s', (_, checkIn, text) => {
	for (const zone of ['Europe/Kyiv', 'America/New_York', 'Asia/Tokyo']) {
		process.env.TZ = zone;
		const { unmount } = render(<CancellationRule checkIn={checkIn} />);
		expect(screen.getByText(text)).toBeInTheDocument();
		unmount();
	}
});

it('the answer in the FAQ is the same rule', () => {
	render(<FAQ />);
	expect(screen.getByText('Free cancellation until the day before check-in.')).toBeInTheDocument();
});
