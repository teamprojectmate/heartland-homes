import type { Prisma } from '@prisma/client';
import { takesNightsOf } from '../bookings/booking-rules';
import type { SearchAccommodationDto } from './dto/search-accommodation.dto';

/** Prisma leaves `%` and `_` as they are, and for PostgreSQL they mean "any letters". */
const likeText = (text: string): string => text.replace(/[\\%_]/g, '\\$&');

/** What the visitor asks for. Who may see a listing is not decided here. */
export const listingFilters = ({
	city,
	type,
	status,
	minDailyRate,
	maxDailyRate,
	guests,
	bedrooms,
	amenities,
	checkIn,
	checkOut,
}: SearchAccommodationDto): Prisma.AccommodationWhereInput => ({
	...(city && { city: { contains: likeText(city), mode: 'insensitive' } }),
	// Prisma skips a condition that is undefined
	type,
	status,
	dailyRate: { gte: minDailyRate, lte: maxDailyRate },
	maxGuests: { gte: guests },
	bedrooms: { gte: bedrooms },
	// Unlike the numbers above, a list that is undefined is an error for Prisma
	...(amenities && { amenities: { hasEvery: amenities } }),
	...(checkIn && checkOut && { bookings: { none: takesNightsOf(checkIn, checkOut) } }),
});
