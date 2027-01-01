import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useSignInState } from '../../hooks/useSignInState';
import type { Accommodation } from '../../types';
import { formatMoney } from '../../utils/formatMoney';
import { readStay, type Stay, writeStay } from '../../utils/stay';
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
	const [stay, setStay] = useState(() => readStay(address));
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

	return (
		<div className="booking-details-card">
			<h5 className="booking-title">{t('accommodations.book')}</h5>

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
