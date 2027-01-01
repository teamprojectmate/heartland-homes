import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useSignInState } from '../../hooks/useSignInState';
import type { Accommodation } from '../../types';
import { formatMoney } from '../../utils/formatMoney';
import { readChoice, type Stay, writeStay } from '../../utils/stay';
import CancellationRule from '../CancellationRule';
import BookingForm from './BookingForm';

type BookingBoxProps = {
	accommodation: Accommodation;
	/** The window on the map: the address there belongs to the search */
	isWindow: boolean;
};

const BookingBox = ({ accommodation, isWindow }: BookingBoxProps) => {
	const { t } = useTranslation();
	const [address, setAddress] = useSearchParams();
	const [stay, setStay] = useState(() => readChoice(address));
	const pageState = useSignInState();
	const { pathname, state } = useLocation();

	const handleStayChange = useCallback(
		(next: Stay) => {
			setStay(next);
			// While the next page loads this one is still here, and must not pull the visitor back
			const isLeaving = window.location.pathname !== pathname;
			if (!isWindow && !isLeaving) setAddress(writeStay(next, address), { replace: true, state });
		},
		[isWindow, pathname, state, address, setAddress],
	);

	// On a phone the form is far below, and the visitor has just signed in to send it
	const boxRef = useRef<HTMLDivElement>(null);
	const isAfterSignIn = !isWindow && Boolean(state?.isAfterSignIn);
	const [wasFilled] = useState(Boolean(stay.checkIn || stay.guests));
	useEffect(() => {
		if (!isAfterSignIn) return;
		if (wasFilled) boxRef.current?.scrollIntoView({ block: 'nearest' });
		// Only once: after that the visitor moves the page, also with «Back»
		setAddress(address, { replace: true, state: null });
	}, [isAfterSignIn, wasFilled, address, setAddress]);

	return (
		<div ref={boxRef} className="booking-details-card">
			<h2 className="booking-title">{t('accommodations.book')}</h2>

			<div className="booking-price">
				<div className="price">{formatMoney(accommodation.dailyRate)}</div>
				<div className="per-night">{t('common.perNight')}</div>
			</div>

			<BookingForm
				accommodation={accommodation}
				onStayChange={handleStayChange}
				signInState={
					isWindow
						? {
								from: {
									pathname: `/accommodations/${accommodation.id}`,
									search: `?${writeStay(stay)}`,
								},
							}
						: pageState
				}
			/>
			<CancellationRule checkIn={stay.checkIn} />
		</div>
	);
};

export default BookingBox;
