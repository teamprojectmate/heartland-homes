import i18next, { type TFunction } from 'i18next';
import type { Accommodation, Booking, User } from '../types';
import { formatDay } from './dateCalc';
import { formatMoney } from './formatMoney';
import { localized } from './translations';

export type Question = {
	title: string;
	text: string;
	/** What the red button does */
	yes: string;
	/** The safe button, «Cancel» when it is not given */
	no?: string;
};

const nameOf = (listing: Partial<Accommodation> | undefined, t: TFunction): string =>
	localized(listing?.name, listing?.nameUk, i18next.language) || t('accommodations.noName');

/** On a line of its own: a Ukrainian date already ends with a full stop. */
const stayOf = ({ accommodation, checkInDate, checkOutDate }: Booking, t: TFunction): string =>
	`${nameOf(accommodation, t)}, ${[checkInDate, checkOutDate]
		.map((day) => formatDay(day).replace(/ /g, '\u00a0'))
		.join(' – ')}`;

/** Names the sum that comes back when the booking is paid. */
export const cancelQuestion = (booking: Booking, t: TFunction): Question => {
	const { payment } = booking;
	const stay = stayOf(booking, t);
	return {
		title: t('booking.cancelTitle'),
		text:
			payment?.status === 'PAID'
				? t('booking.cancelPaidText', { stay, amount: formatMoney(payment.amount) })
				: t('booking.cancelText', { stay }),
		yes: t('booking.cancelYes'),
		no: t('booking.cancelNo'),
	};
};

/** A manager is asked only when the change moves money. */
export const statusQuestion = (booking: Booking, next: string, t: TFunction): Question | null =>
	next === 'CANCELED' && booking.payment?.status === 'PAID' ? cancelQuestion(booking, t) : null;

export const deleteBookingQuestion = (booking: Booking, t: TFunction): Question => ({
	title: t('booking.deleteTitle'),
	text: t('booking.deleteText', { stay: stayOf(booking, t) }),
	yes: t('common.delete'),
	no: t('booking.deleteNo'),
});

export const deleteListingQuestion = (listing: Accommodation, t: TFunction): Question => ({
	title: t('accommodations.deleteTitle'),
	text: t('accommodations.deleteText', { name: nameOf(listing, t) }),
	yes: t('common.delete'),
});

/** A row of the list of people. */
export type Person = Omit<User, 'lastName'> & { lastName?: string };

export const deleteUserQuestion = (person: Person, t: TFunction): Question => ({
	title: t('admin.deleteUserTitle'),
	text: t('admin.deleteUserText', {
		name: [person.firstName, person.lastName].filter(Boolean).join(' '),
		email: person.email,
	}),
	yes: t('common.delete'),
});
