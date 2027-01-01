import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import type { Accommodation } from '../types';
import { isPossibleCheckOut, isStayFree } from '../utils/bookingRules';
import { cleanChoice, guestsFrom, readChoice, type Stay } from '../utils/stay';
import { INPUT_LIMITS } from '../validation/limits';
import { type BookingFormData, bookingSchema } from '../validation/schemas';
import { useBookedNights } from './useBookedNights';

/** The dates and guests of a booking. They start from the address; every later change is reported. */
export const useBookingForm = (
	{ id, maxGuests }: Accommodation,
	onStayChange: (stay: Stay) => void,
) => {
	const [address] = useSearchParams();
	const { bookedNights, failed: bookedDatesFailed } = useBookedNights(id);
	const [takenDates, setTakenDates] = useState<string[]>([]);

	const form = useForm<BookingFormData>({
		resolver: zodResolver(bookingSchema),
		defaultValues: {
			checkInDate: readChoice(address).checkIn,
			checkOutDate: readChoice(address).checkOut,
			guests: guestsFrom(address.get('guests'), maxGuests ?? INPUT_LIMITS.guests),
		},
	});
	const { watch, getValues, setValue } = form;

	useEffect(() => {
		const { unsubscribe } = watch(({ checkInDate = '', checkOutDate = '', guests }) =>
			onStayChange(
				cleanChoice({ checkIn: checkInDate, checkOut: checkOutDate, guests: String(guests) }),
			),
		);
		return unsubscribe;
	}, [watch, onStayChange]);

	const clearDates = useCallback(() => {
		setValue('checkInDate', '');
		setValue('checkOutDate', '');
	}, [setValue]);

	// The booked nights come later than the dates from the address
	useEffect(() => {
		const { checkInDate, checkOutDate } = getValues();
		if (isStayFree(checkInDate, checkOutDate, bookedNights)) return;
		clearDates();
		setTakenDates([checkInDate, checkOutDate].filter(Boolean));
	}, [bookedNights, getValues, clearDates]);

	const handleCheckIn = (checkIn: string) => {
		setTakenDates([]);
		const { checkOutDate } = getValues();
		if (!checkIn || !checkOutDate) return;
		if (!isPossibleCheckOut(checkIn, checkOutDate, bookedNights)) setValue('checkOutDate', '');
	};

	return { form, bookedNights, bookedDatesFailed, takenDates, clearDates, handleCheckIn };
};
