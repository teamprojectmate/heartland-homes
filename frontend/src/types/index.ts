export type UserRole = 'customer' | 'manager' | 'admin';

export type AccommodationType =
	'HOUSE' | 'APARTMENT' | 'HOTEL' | 'VACATION_HOME' | 'HOSTEL' | 'COTTAGE';

export type AccommodationStatus = 'REQUIRES_VERIFICATION' | 'PERMITTED' | 'REJECTED';

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELED' | 'COMPLETED';

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'CANCELED';

export type User = {
	id: number;
	email: string;
	firstName: string;
	lastName: string;
	role?: string;
	roles?: string[];
	cleanRole?: UserRole;
	isDemo?: boolean;
};

export type Accommodation = {
	id: number;
	name: string;
	nameUk?: string | null;
	type: AccommodationType;
	status: AccommodationStatus;
	city: string;
	address: string;
	latitude: number | null;
	longitude: number | null;
	bedrooms: number | null;
	/** `null`: the owner has not said. No key at all: the API does not know guests yet */
	maxGuests?: number | null;
	dailyRate: number;
	amenities: string[];
	imageUrl: string;
	image?: string | null;
	/** Only in the answer with one listing, as `images` */
	description?: string | null;
	descriptionUk?: string | null;
	userId?: number;
	/** A free text, usually «55m²» */
	size?: string | null;
	location?: string | null;
	locationUk?: string | null;
	images?: string[];
	/** Only in the answer to a search with dates */
	stay?: { nights: number; total: number };
	/** Set only for the listings of the public demo */
	demoKind?: 'SEED' | 'PRACTICE' | null;
	createdAt: string;
	/** The version of the listing: a manager approves only the one they have seen */
	updatedAt: string;
	/** The owner */
	user?: Pick<User, 'id' | 'firstName' | 'lastName'>;
};

export type Booking = {
	id: number;
	accommodationId: number;
	userId?: number;
	checkInDate: string;
	checkOutDate: string;
	status: BookingStatus;
	/** Nights × price on the day of booking, saved by the API */
	totalPrice: number;
	/** Empty in bookings made before the API asked for it */
	guests?: number | null;
	createdAt: string;
	/** A booking on which the demo manager tries the statuses */
	isPractice?: boolean;
	accommodation?: Accommodation;
	user?: User;
	payment?: Payment | null;
};

export type CreateBookingPayload = {
	accommodationId: number;
	checkInDate: string;
	checkOutDate: string;
	guests?: number;
};

export type Payment = {
	id: number;
	bookingId: number;
	amount: number;
	currency: string;
	status: PaymentStatus;
	sessionUrl?: string | null;
	/** When the Stripe page closes */
	expiresAt?: string | null;
	/** The bank did not accept the refund: it cannot be repeated */
	refundFailedAt?: string | null;
	createdAt?: string;
	/** Embedded by the API (booking + its accommodation) */
	booking?: Booking;
};

export type PaginatedResponse<T> = {
	content: T[];
	page: number;
	size: number;
	totalElements: number;
	totalPages: number;
};
