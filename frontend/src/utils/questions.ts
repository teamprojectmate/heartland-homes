import i18next, { type TFunction } from 'i18next';
import type { Accommodation, Booking, User } from '../types';
import { formatStay } from './dateCalc';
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
	`${nameOf(accommodation, t)}, ${formatStay(checkInDate, checkOutDate)}`;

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

/** Only a cancel is asked about: it cannot be undone. */
export const statusQuestion = (booking: Booking, next: string, t: TFunction): Question | null =>
	next === 'CANCELED' ? cancelQuestion(booking, t) : null;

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

export const rejectListingQuestion = (listing: Accommodation, t: TFunction): Question => ({
	title: t('accommodations.rejectTitle'),
	text: t('accommodations.rejectText', { name: nameOf(listing, t) }),
	yes: t('accommodations.reject'),
});

export const leaveFormQuestion = (t: TFunction): Question => ({
	title: t('listingForm.leaveTitle'),
	text: t('listingForm.leaveText'),
	yes: t('listingForm.leaveYes'),
	no: t('listingForm.leaveNo'),
});

export const deleteUserQuestion = (person: User, t: TFunction): Question => ({
	title: t('admin.deleteUserTitle'),
	text: t('admin.deleteUserText', {
		name: [person.firstName, person.lastName].filter(Boolean).join(' '),
		email: person.email,
	}),
	yes: t('common.delete'),
});
