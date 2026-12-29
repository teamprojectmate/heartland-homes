import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import i18n from '../i18n';
import type { Booking, BookingStatus, PaymentStatus } from '../types';
import { closedStatuses, MAX_DAYS_AHEAD, MAX_NIGHTS, NEXT_STATUSES } from './bookingRules';

type ApiRules = {
	NEXT_STATUSES: typeof NEXT_STATUSES;
	MAX_NIGHTS: number;
	MAX_DAYS_AHEAD: number;
	BOOKING_MESSAGES: Record<string, string>;
};
// Not a plain import: then TypeScript would need the packages of the API,
// and CI does not install them for the page
const [apiRules] = Object.values(
	import.meta.glob<ApiRules>('../../../backend-nest/src/bookings/booking-rules.ts', {
		eager: true,
	}),
);

it('the table of statuses is the one of the API', () => {
	expect(NEXT_STATUSES).toEqual(apiRules.NEXT_STATUSES);
});

it('the limits of a stay are those of the API', () => {
	expect([MAX_NIGHTS, MAX_DAYS_AHEAD]).toEqual([apiRules.MAX_NIGHTS, apiRules.MAX_DAYS_AHEAD]);
});

it.each<[BookingStatus, PaymentStatus | undefined, BookingStatus[]]>([
	['PENDING', undefined, ['COMPLETED']],
	['PENDING', 'PENDING', ['COMPLETED']],
	['PENDING', 'PAID', ['CANCELED', 'COMPLETED']],
	['CONFIRMED', undefined, ['PENDING']],
	['CONFIRMED', 'PAID', ['PENDING', 'CANCELED']],
	['CANCELED', undefined, ['PENDING', 'CONFIRMED', 'COMPLETED']],
	['COMPLETED', 'PAID', ['PENDING', 'CONFIRMED', 'CANCELED']],
])('%s with the payment %s: closed are %j', (status, paymentStatus, closed) => {
	const payment = paymentStatus && {
		id: 1,
		bookingId: 1,
		amount: 1,
		currency: 'UAH',
		status: paymentStatus,
	};
	expect(closedStatuses({ status, payment } as Booking)).toEqual(closed);
});

/** Only Stripe can get this one. */
const NOT_FOR_THE_PAGE = ['Invalid webhook signature'];

const refusals = [
	'accommodations/accommodations.service.ts',
	'bookings/bookings.service.ts',
	'bookings/lock-booking.ts',
	'payments/checkout.service.ts',
	'payments/payments.service.ts',
	'payments/settlement.service.ts',
	'users/users.service.ts',
	'common/filters/database-refusal.ts',
].flatMap((file) => {
	const code = readFileSync(`../backend-nest/src/${file}`, 'utf8');
	const texts = [...code.matchAll(/(?:Exception\(\s*|HttpStatus\.\w+, message: )'([^']+)'/g)].map(
		([, text]) => text,
	);
	if (texts.length === 0) throw new Error(`No refusals in ${file}`);
	return texts;
});

it.each(['en', 'uk'])('every refusal of the API has a text: %s', (language) => {
	const messages = [...Object.values(apiRules.BOOKING_MESSAGES), ...refusals].filter(
		(message) => !NOT_FOR_THE_PAGE.includes(message),
	);
	const withoutText = messages.filter(
		(message) => !i18n.exists(`apiErrors.${message}`, { lng: language, fallbackLng: [] }),
	);
	expect(withoutText).toEqual([]);
});
