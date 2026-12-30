import { zodResolver } from '@hookform/resolvers/zod';
import { addDays } from 'date-fns';
import { useEffect, useMemo, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useBookedNights } from '../../hooks/useBookedNights';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { selectIsSignedIn } from '../../store/slices/authSlice';
import { clearBookingsError, createBooking } from '../../store/slices/bookingsSlice';
import '../../styles/components/booking/_booking-form.scss';
import type { Accommodation } from '../../types';
import { fromDateKey } from '../../utils/bookingDates';
import { checkInLimits, lastCheckOut, MAX_NIGHTS } from '../../utils/bookingRules';
import { calcNights } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { type BookingFormData, bookingSchema } from '../../validation/schemas';
import Notification from '../Notification';
import BookingDateField from './BookingDateField';

const BookingForm = ({ accommodation }: { accommodation: Accommodation }) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const { createStatus } = useAppSelector((state) => state.bookings);
	const isAuthenticated = useAppSelector(selectIsSignedIn);

	const { bookedNights, failed: bookedDatesFailed } = useBookedNights(accommodation.id);
	const isOpenRef = useRef(false);

	useEffect(() => {
		isOpenRef.current = true;
		return () => {
			isOpenRef.current = false;
		};
	}, []);

	const {
		control,
		handleSubmit,
		setError,
		clearErrors,
		setValue,
		formState: { errors },
	} = useForm<BookingFormData>({
		resolver: zodResolver(bookingSchema),
		defaultValues: { checkInDate: '', checkOutDate: '' },
	});

	const checkInDate = useWatch({ control, name: 'checkInDate' });
	const checkOutDate = useWatch({ control, name: 'checkOutDate' });

	const checkInDay = checkInDate ? fromDateKey(checkInDate) : null;
	const { first, last } = checkInLimits(new Date());

	const clearImpossibleCheckOut = (newCheckIn: string) => {
		if (!newCheckIn || !checkOutDate) return;
		const arrival = fromDateKey(newCheckIn);
		const departure = fromDateKey(checkOutDate);
		if (departure <= arrival || departure > lastCheckOut(arrival, bookedNights)) {
			setValue('checkOutDate', '');
		}
	};

	const totalPrice = useMemo(() => {
		if (!checkInDate || !checkOutDate) return 0;
		return calcNights(checkInDate, checkOutDate) * accommodation.dailyRate;
	}, [checkInDate, checkOutDate, accommodation.dailyRate]);

	const onSubmit = async (data: BookingFormData) => {
		if (!isAuthenticated) {
			setError('root', { message: t('booking.loginRequired') });
			return;
		}

		const resultAction = await dispatch(
			createBooking({
				accommodationId: accommodation.id,
				checkInDate: data.checkInDate,
				checkOutDate: data.checkOutDate,
			}),
		);

		// The visitor may have moved on while the server was waking up: then the page shows the error
		if (!isOpenRef.current) return;

		if (createBooking.fulfilled.match(resultAction)) {
			navigate('/my-bookings');
		} else {
			// Here the form shows it, so the page must not show it a second time
			dispatch(clearBookingsError());
			setError('root', { message: resultAction.payload ?? t('booking.createError') });
		}
	};

	return (
		<form onSubmit={handleSubmit(onSubmit)} className="booking-form">
			{bookedDatesFailed && <Notification message={t('booking.bookedDatesError')} type="warning" />}

			<BookingDateField
				id="check-in-date"
				name="checkInDate"
				control={control}
				label={t('booking.checkInDate')}
				className="form-group"
				minDate={first}
				maxDate={last}
				excludeDates={bookedNights}
				onPick={clearImpossibleCheckOut}
			/>
			<BookingDateField
				id="check-out-date"
				name="checkOutDate"
				control={control}
				label={t('booking.checkOutDate')}
				className="form-group form-group-spacing"
				minDate={addDays(checkInDay ?? first, 1)}
				maxDate={checkInDay ? lastCheckOut(checkInDay, bookedNights) : addDays(last, MAX_NIGHTS)}
			/>

			{totalPrice > 0 && (
				<p className="total-price">
					{t('booking.totalAmount')}: <strong>{formatMoney(totalPrice)}</strong>
				</p>
			)}

			{errors.root && (
				<Notification
					message={errors.root.message || ''}
					type="danger"
					onClose={() => clearErrors('root')}
				/>
			)}

			<button type="submit" className="btn-primary" disabled={createStatus === 'loading'}>
				{createStatus === 'loading' ? t('booking.booking') : t('booking.bookNow')}
			</button>
		</form>
	);
};

export default BookingForm;
