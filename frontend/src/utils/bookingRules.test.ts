import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import i18n from '../i18n';
import type { Booking, BookingStatus, Payment, PaymentStatus } from '../types';
import {
	bookingActions,
	closedStatuses,
	MAX_DAYS_AHEAD,
	MAX_NIGHTS,
	MINUTES_TO_PAY,
	NEXT_STATUSES,
	paymentState,
	shownStatus,
} from './bookingRules';

type ApiRules = {
	NEXT_STATUSES: typeof NEXT_STATUSES;
	MAX_NIGHTS: number;
	MAX_DAYS_AHEAD: number;
	MINUTES_TO_PAY: number;
	refusePayment: (booking: object, today: Date) => string | undefined;
	refuseStatus: (
		booking: object,
		next: BookingStatus,
		isManager: boolean,
		today: Date,
	) => string | undefined;
	isTimeToPayOver: (booking: object, now: Date) => boolean;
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
	expect([MAX_NIGHTS, MAX_DAYS_AHEAD, MINUTES_TO_PAY]).toEqual([
		apiRules.MAX_NIGHTS,
		apiRules.MAX_DAYS_AHEAD,
		apiRules.MINUTES_TO_PAY,
	]);
});

it.each<[BookingStatus, BookingStatus[]]>([
	['PENDING', ['COMPLETED']],
	['CONFIRMED', ['PENDING']],
	['CANCELED', ['PENDING', 'CONFIRMED', 'COMPLETED']],
	['COMPLETED', ['PENDING', 'CONFIRMED', 'CANCELED']],
])('%s: a manager cannot choose %j', (status, closed) => {
	expect(closedStatuses({ status })).toEqual(closed);
});

describe('what a guest can do', () => {
	// Already 2 June in Kyiv, still 1 June in London
	const NOW = new Date('2099-06-01T21:30:00.000Z');
	const TODAY = new Date('2099-06-02T00:00:00.000Z');
	const minutes = (count: number) => new Date(NOW.getTime() + count * 60_000).toISOString();
	const day = (date: string) => `2099-06-${date}T00:00:00.000Z`;
	const stay = (fields: object = {}): Booking =>
		({
			status: 'PENDING',
			createdAt: minutes(-1),
			checkInDate: day('03'),
			checkOutDate: day('05'),
			accommodation: { status: 'PERMITTED' },
			payment: null,
			...fields,
		}) as Booking;
	const paid = { status: 'PAID' } as Payment;
	const can = (fields: object) => {
		const actions = bookingActions(stay(fields), NOW);
		const names = ['canPay', 'canCancel', 'canRepeatRefund'] as const;
		return names.filter((name) => actions[name]);
	};

	it.each([
		['waiting', {}, ['canPay', 'canCancel']],
		['confirmed without a payment', { status: 'CONFIRMED' }, ['canPay', 'canCancel']],
		['paid', { status: 'CONFIRMED', payment: paid }, ['canCancel']],
		['the last payment failed', { payment: { status: 'FAILED' } }, ['canPay', 'canCancel']],
		['the last payment was canceled', { payment: { status: 'CANCELED' } }, ['canPay', 'canCancel']],
		['check-in is today', { checkInDate: day('02') }, ['canPay']],
		['check-out is today', { checkInDate: day('01'), checkOutDate: day('02') }, []],
		['the listing is rejected', { accommodation: { status: 'REJECTED' } }, ['canCancel']],
		['canceled', { status: 'CANCELED' }, []],
		['canceled, the money is not back', { status: 'CANCELED', payment: paid }, ['canRepeatRefund']],
		[
			'canceled, the bank refused the refund',
			{ status: 'CANCELED', payment: { ...paid, refundFailedAt: NOW.toISOString() } },
			[],
		],
		['refunded', { status: 'CANCELED', payment: { status: 'REFUNDED' } }, []],
		['completed', { status: 'COMPLETED', payment: paid }, []],
	])('%s', (_, fields, expected) => {
		expect(can(fields)).toEqual(expected);
	});

	const page = (expiresIn: number, status = 'PENDING') => ({
		status,
		sessionUrl: 'https://checkout.stripe.com/1',
		expiresAt: minutes(expiresIn),
	});
	it.each([
		['29 minutes', { createdAt: minutes(-29) }, 1],
		['30 minutes', { createdAt: minutes(-30) }, null],
		['31 minutes, the page is open', { createdAt: minutes(-31), payment: page(5) }, 5],
		['31 minutes, the page is closed', { createdAt: minutes(-31), payment: page(-1) }, null],
		[
			'31 minutes, the guest came back from the open page',
			{ createdAt: minutes(-31), payment: page(5, 'CANCELED') },
			5,
		],
		['the page closes before the 30 minutes', { createdAt: minutes(-10), payment: page(5) }, 20],
		['31 minutes, the start failed', { createdAt: minutes(-31), payment: page(5, 'FAILED') }, null],
		[
			'31 minutes, the page has no address yet',
			{ createdAt: minutes(-31), payment: { ...page(5), sessionUrl: null } },
			null,
		],
	])('time to pay: %s', (_, fields, minutesLeft) => {
		const { canPay, payUntil } = bookingActions(stay(fields), NOW);
		expect(canPay).toBe(minutesLeft !== null);
		if (minutesLeft !== null) expect(payUntil?.toISOString()).toBe(minutes(minutesLeft));
	});

	it.each([
		['confirmed', { status: 'CONFIRMED' }],
		['practice', { isPractice: true }],
	])('a %s booking has no time limit', (_, fields) => {
		const actions = bookingActions(stay({ createdAt: minutes(-600), ...fields }), NOW);
		expect(actions).toMatchObject({ canPay: true, payUntil: null });
	});

	it('is what the API allows, for every status, payment and day', () => {
		const statuses = Object.keys(NEXT_STATUSES) as BookingStatus[];
		const payments: (PaymentStatus | null)[] = [
			null,
			'PENDING',
			'PAID',
			'FAILED',
			'CANCELED',
			'REFUNDED',
		];
		const days = [
			['03', '05'],
			['02', '04'],
			['01', '03'],
			['01', '02'],
			['28', '30'],
		];
		const ages = [-1, -31];
		for (const status of statuses)
			for (const paymentStatus of payments)
				for (const [checkIn, checkOut] of days)
					for (const age of ages) {
						const booking = stay({
							status,
							createdAt: minutes(age),
							checkInDate: day(checkIn as string),
							checkOutDate: day(checkOut as string),
							payment: paymentStatus && { status: paymentStatus },
						});
						const saved = {
							...booking,
							createdAt: new Date(booking.createdAt),
							checkInDate: new Date(booking.checkInDate),
							checkOutDate: new Date(booking.checkOutDate),
						};
						// A canceled booking is refused by the API before its other rules
						const canPay =
							status !== 'CANCELED' &&
							!apiRules.refusePayment(saved, TODAY) &&
							!apiRules.isTimeToPayOver(saved, NOW);
						const canCancel = !apiRules.refuseStatus(saved, 'CANCELED', false, TODAY);
						const name = [status, paymentStatus, checkIn, checkOut, age].join(' ');
						expect(bookingActions(booking, NOW), name).toMatchObject({ canPay, canCancel });
					}
	});

	it('money is waiting for a refund only after a cancel', () => {
		expect(paymentState(paid, 'CONFIRMED')).toBe('PAID');
		expect(paymentState(paid, 'COMPLETED')).toBe('PAID');
		expect(paymentState(paid, 'CANCELED')).toBe('WAITING_FOR_REFUND');
	});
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

describe('shownStatus', () => {
	// 23:30 in Kyiv on 5 June, and half an hour later
	const evening = new Date('2026-06-05T20:30:00Z');
	const nextDay = new Date('2026-06-05T21:00:00Z');
	const stay = (status: BookingStatus) => ({ status, checkOutDate: '2026-06-06T00:00:00.000Z' });

	it('a confirmed stay is completed from the day of check-out in Kyiv, as in the API', () => {
		expect(shownStatus(stay('CONFIRMED'), evening)).toBe('CONFIRMED');
		expect(shownStatus(stay('CONFIRMED'), nextDay)).toBe('COMPLETED');
	});

	it.each(['PENDING', 'CANCELED'] as const)('%s stays itself', (status) => {
		expect(shownStatus(stay(status), nextDay)).toBe(status);
	});
});
