import { isValid } from 'date-fns';
import { INPUT_LIMITS } from '../validation/limits';
import { fromDateKey, toDateKey } from './bookingDates';
import { checkInLimits, isPossibleCheckOut } from './bookingRules';

/** What a visitor carries from the search to the booking. An empty text: not chosen. */
export type Stay = { checkIn: string; checkOut: string; guests: string };

const isDay = (value: string): boolean =>
	/^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(fromDateKey(value));

/** A whole number from 1 to `max`, otherwise empty. */
export const cleanCount = (value: string, max: number): string => {
	const count = /^\d+$/.test(value) ? Number(value) : 0;
	return count >= 1 && count <= max ? String(count) : '';
};

const isCheckInAllowed = (checkIn: string, now: Date): boolean => {
	const { first, last } = checkInLimits(now);
	return isDay(checkIn) && checkIn >= toDateKey(first) && checkIn <= toDateKey(last);
};

const areDatesAllowed = (checkIn: string, checkOut: string, now: Date): boolean =>
	isCheckInAllowed(checkIn, now) && isDay(checkOut) && isPossibleCheckOut(checkIn, checkOut);

/** One date without the other says nothing to a search, so both stay or both go. */
export const cleanStay = ({ checkIn, checkOut, guests }: Stay, now = new Date()): Stay => ({
	...(areDatesAllowed(checkIn, checkOut, now)
		? { checkIn, checkOut }
		: { checkIn: '', checkOut: '' }),
	guests: cleanCount(guests, INPUT_LIMITS.guests),
});

/** In a booking form a check-in can wait for its check-out, also while the visitor signs in. */
export const cleanChoice = (choice: Stay, now = new Date()): Stay => {
	const stay = cleanStay(choice, now);
	const isWaiting = !choice.checkOut && isCheckInAllowed(choice.checkIn, now);
	return isWaiting ? { ...stay, checkIn: choice.checkIn } : stay;
};

const inAddress = (params: URLSearchParams): Stay => ({
	checkIn: params.get('checkIn') ?? '',
	checkOut: params.get('checkOut') ?? '',
	guests: params.get('guests') ?? '',
});

export const readStay = (params: URLSearchParams): Stay => cleanStay(inAddress(params));

export const readChoice = (params: URLSearchParams): Stay => cleanChoice(inAddress(params));

/** These dates and guests in an address. Its other parameters stay as they are. */
export const writeStay = (stay: Stay, params = new URLSearchParams()): URLSearchParams => {
	const next = new URLSearchParams(params);
	for (const [name, value] of Object.entries(stay)) {
		if (value) next.set(name, value);
		else next.delete(name);
	}
	return next;
};

/** The page of a listing with the dates and the guests of this address. */
export const listingPath = (id: number, params: URLSearchParams): string => {
	const chosen = writeStay(readStay(params)).toString();
	return `/accommodations/${id}${chosen && `?${chosen}`}`;
};

/** The guests from an address: a bigger number becomes the maximum, anything else becomes one. */
export const guestsFrom = (value: string | null, max: number): number =>
	/^\d+$/.test(value ?? '') ? Math.min(Math.max(Number(value), 1), max) : 1;
