import type { Booking, BookingStatus, Prisma } from '@prisma/client';

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const PRACTICE_NIGHTS = 3;
const SEARCH_DAYS = 60;

export type Stay = Pick<Booking, 'accommodationId' | 'checkInDate' | 'checkOutDate'>;

export const PRACTICE_LISTING = {
	name: 'Classic Apartment on Virmenska',
	nameUk: 'Класична квартира на Вірменській',
	type: 'APARTMENT',
	city: 'Lviv',
	location: 'Virmenska St, 20',
	locationUk: 'вул. Вірменська, 20',
	latitude: 49.8433,
	longitude: 24.0304,
	size: '48m²',
	bedrooms: 1,
	dailyRate: 2200,
	amenities: ['WiFi', 'Kitchen', 'Washing Machine'],
	image: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=800',
} satisfies Partial<Prisma.AccommodationUncheckedCreateInput>;

/** `firstDay` is counted from today. A completed stay is in the past, so its days are tried backwards. */
export const PRACTICE_BOOKINGS: readonly { status: BookingStatus; firstDay: number }[] = [
	{ status: 'PENDING', firstDay: 7 },
	{ status: 'CONFIRMED', firstDay: 14 },
	{ status: 'CANCELED', firstDay: 21 },
	{ status: 'COMPLETED', firstDay: -14 },
];

const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * MS_PER_DAY);

/** The calendar day in Kyiv, kept like all dates of bookings: midnight UTC. */
export const kyivDay = (now: Date): Date =>
	new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(now));

/** Goes to the next listing when somebody has booked this one for the whole period. */
export function findFreeStay(
	listingIds: number[],
	taken: Stay[],
	today: Date,
	firstDay: number,
): Stay | undefined {
	for (const accommodationId of listingIds) {
		const stays = taken.filter((stay) => stay.accommodationId === accommodationId);

		for (let shift = 0; shift < SEARCH_DAYS; shift++) {
			const checkInDate = addDays(today, firstDay + Math.sign(firstDay) * shift);
			const checkOutDate = addDays(checkInDate, PRACTICE_NIGHTS);
			const isFree = stays.every(
				(stay) => stay.checkInDate >= checkOutDate || stay.checkOutDate <= checkInDate,
			);
			if (isFree) {
				return { accommodationId, checkInDate, checkOutDate };
			}
		}
	}
	return undefined;
}
