import type { BookingStatus, PaymentStatus } from '@prisma/client';
import { addDays } from '../common/calendar';
import { BOOKING_MESSAGES, refuseNewDates, refuseStatus, refuseStay } from './booking-rules';

const TODAY = new Date('2027-03-10');
const inDays = (days: number): Date => addDays(TODAY, days);

describe('refuseStay', () => {
	it.each([
		['one night from today', 0, 1, undefined],
		['60 nights', 5, 65, undefined],
		['61 nights', 5, 66, BOOKING_MESSAGES.tooLong],
		['check-in in 365 days', 365, 366, undefined],
		['check-in in 366 days', 366, 367, BOOKING_MESSAGES.tooFar],
		['check-in yesterday', -1, 1, BOOKING_MESSAGES.past],
		['no nights', 5, 5, BOOKING_MESSAGES.order],
		['check-out before check-in', 5, 4, BOOKING_MESSAGES.order],
	])('%s', (_name, checkIn, checkOut, expected) => {
		expect(refuseStay(inDays(checkIn), inDays(checkOut), TODAY)).toBe(expected);
	});
});

const booking = (status: BookingStatus, payment?: PaymentStatus, checkInDate = inDays(5)) => ({
	status,
	checkInDate,
	payment: payment ? { status: payment } : null,
});

describe('refuseNewDates', () => {
	it('allows them only for a waiting booking without a payment', () => {
		expect(refuseNewDates(booking('PENDING'), false, TODAY)).toBeUndefined();
		for (const status of ['CONFIRMED', 'CANCELED', 'COMPLETED'] as const) {
			expect(refuseNewDates(booking(status), true, TODAY)).toBe(BOOKING_MESSAGES.datesFixed);
		}
	});

	it.each<PaymentStatus>(['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'CANCELED'])(
		'refuses them after a payment that is %s',
		(payment) => {
			expect(refuseNewDates(booking('PENDING', payment), true, TODAY)).toBe(
				BOOKING_MESSAGES.datesFixed,
			);
		},
	);
});

describe('refuseNewDates, close to check-in', () => {
	it.each([
		['a customer, the day before', false, 1, undefined],
		['a customer, on the day', false, 0, BOOKING_MESSAGES.tooLate],
		['a manager, on the day', true, 0, undefined],
	])('%s', (_name, isManager, checkIn, expected) => {
		const row = booking('PENDING', undefined, inDays(checkIn));
		expect(refuseNewDates(row, isManager, TODAY)).toBe(expected);
	});
});

describe('refuseStatus, cancel', () => {
	it.each([
		['a customer, the day before check-in', false, 1, undefined],
		['a customer, on the day of check-in', false, 0, BOOKING_MESSAGES.tooLate],
		['a customer, after check-in', false, -3, BOOKING_MESSAGES.tooLate],
		['a manager, on the day of check-in', true, 0, undefined],
	])('%s', (_name, isManager, checkIn, expected) => {
		const row = booking('CONFIRMED', undefined, inDays(checkIn));
		expect(refuseStatus(row, 'CANCELED', isManager, TODAY)).toBe(expected);
	});

	it.each([true, false])('is refused for a paid one, manager: %s', (isManager) => {
		expect(refuseStatus(booking('CONFIRMED', 'PAID'), 'CANCELED', isManager, TODAY)).toBe(
			BOOKING_MESSAGES.paid,
		);
	});
});
