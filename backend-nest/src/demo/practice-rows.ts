import type { Booking, BookingStatus, Prisma } from '@prisma/client';
import { addDays } from '../common/calendar';

const PRACTICE_NIGHTS = 3;
const SEARCH_DAYS = 60;
/** Every listing of the demo takes at least so many. */
export const PRACTICE_GUESTS = 2;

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
	maxGuests: 2,
	dailyRate: 2200,
	amenities: ['WiFi', 'Kitchen', 'Washing Machine'],
	image: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=800',
	description:
		'A 48 m² apartment for two on Virmenska Street in Lviv. It has one bedroom, a kitchen and a washing machine.',
	descriptionUk:
		'Квартира для двох гостей, 48 м², на вулиці Вірменській у Львові. Є одна спальня, кухня й пральна машина.',
	images: [
		'https://images.unsplash.com/photo-1713832140683-127683601a67?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MTZ8fGFwYXJ0bWVudCUyMGRpbmluZyUyMHRhYmxlfGVufDF8MHx8fDE3OTg3NDEyNDh8MA&ixlib=rb-4.1.0&w=800',
		'https://images.unsplash.com/photo-1609266117579-5bb972860d27?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8OHx8c21hbGwlMjBhcGFydG1lbnQlMjBraXRjaGVufGVufDF8MHx8fDE3OTg3NDEyODZ8MA&ixlib=rb-4.1.0&w=800',
		'https://images.unsplash.com/photo-1720430499911-e9561ba73fa3?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8Mnx8d2FzaGluZyUyMG1hY2hpbmUlMjBpbiUyMGJhdGhyb29tfGVufDF8MHx8fDE3OTg3NDM2Njl8MA&ixlib=rb-4.1.0&w=800',
		'https://images.unsplash.com/photo-1720430499886-8943f89990e1?ixid=M3wxMTgxNjQ0fDB8MXxzZWFyY2h8MXx8d2FzaGluZyUyMG1hY2hpbmUlMjBpbiUyMGJhdGhyb29tfGVufDF8MHx8fDE3OTg3NDM2Njl8MA&ixlib=rb-4.1.0&w=800',
	],
} satisfies Partial<Prisma.AccommodationUncheckedCreateInput>;

/** `firstDay` is counted from today. No completed one: the seeded stays show it, and they are paid. */
export const PRACTICE_BOOKINGS: readonly { status: BookingStatus; firstDay: number }[] = [
	{ status: 'PENDING', firstDay: 7 },
	{ status: 'CONFIRMED', firstDay: 14 },
	{ status: 'CANCELED', firstDay: 21 },
];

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
			const checkInDate = addDays(today, firstDay + shift);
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
