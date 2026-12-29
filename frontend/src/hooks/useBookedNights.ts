import { useEffect, useMemo, useState } from 'react';
import { getBookedDates } from '../api/accommodations/accommodationService';
import { type BookedRange, expandBookedNights } from '../utils/bookingDates';

/** The nights of a listing that are already taken. */
export const useBookedNights = (accommodationId: number) => {
	const [bookedRanges, setBookedRanges] = useState<BookedRange[]>([]);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		// Ignore a late response for a previous accommodation (the id can change while a request is in flight)
		let isCurrent = true;
		setFailed(false);

		getBookedDates(accommodationId)
			.then((ranges) => {
				if (isCurrent) setBookedRanges(ranges);
			})
			.catch(() => {
				if (!isCurrent) return;
				setBookedRanges([]);
				setFailed(true);
			});

		return () => {
			isCurrent = false;
		};
	}, [accommodationId]);

	const bookedNights = useMemo(() => expandBookedNights(bookedRanges), [bookedRanges]);

	return { bookedNights, failed };
};
