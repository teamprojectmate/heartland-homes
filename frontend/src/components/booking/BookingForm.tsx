import { addDays } from 'date-fns';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useBookingForm } from '../../hooks/useBookingForm';
import { useIsOpenRef } from '../../hooks/useIsOpenRef';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { selectIsSignedIn } from '../../store/slices/authSlice';
import { clearBookingsError, createBooking } from '../../store/slices/bookingsSlice';
import '../../styles/components/booking/_booking-form.scss';
import type { Accommodation } from '../../types';
import { fromDateKey } from '../../utils/bookingDates';
import { checkInLimits, lastCheckOut, MAX_NIGHTS } from '../../utils/bookingRules';
import { calcNights, formatDay } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import type { Stay } from '../../utils/stay';
import type { BookingFormData } from '../../validation/schemas';
import Notification from '../Notification';
import BookingDateField from './BookingDateField';
import GuestsField from './GuestsField';

type BookingFormProps = {
	accommodation: Accommodation;
	onStayChange: (stay: Stay) => void;
	/** For the link to sign-in: where to return, with which dates and guests */
	signInState: unknown;
};

const BookingForm = ({ accommodation, onStayChange, signInState }: BookingFormProps) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const { createStatus } = useAppSelector((state) => state.bookings);
	const isAuthenticated = useAppSelector(selectIsSignedIn);

	const { maxGuests } = accommodation;
	const isOpenRef = useIsOpenRef();
	const { pathname } = useLocation();

	const { form, bookedNights, bookedDatesFailed, takenDates, clearDates, handleCheckIn } =
		useBookingForm(accommodation, onStayChange);
	const { control, register, handleSubmit, setError, clearErrors, formState } = form;
	const { errors } = formState;

	const checkInDate = useWatch({ control, name: 'checkInDate' });
	const checkOutDate = useWatch({ control, name: 'checkOutDate' });

	const checkInDay = checkInDate ? fromDateKey(checkInDate) : null;
	const { first, last } = checkInLimits(new Date());

	const nights = checkInDate && checkOutDate ? calcNights(checkInDate, checkOutDate) : 0;
	const totalPrice = nights * accommodation.dailyRate;

	const onSubmit = async (data: BookingFormData) => {
		const resultAction = await dispatch(
			createBooking({
				accommodationId: accommodation.id,
				checkInDate: data.checkInDate,
				checkOutDate: data.checkOutDate,
				// The API of the previous version does not send the key, and refuses a booking with guests
				...(maxGuests !== undefined && { guests: data.guests }),
			}),
		);

		// The visitor may have moved on while the server was waking up: then the page shows the error
		// While the next page loads this one is still here
		const isLeaving = window.location.pathname !== pathname;
		if (!isOpenRef.current || isLeaving) return;

		if (createBooking.fulfilled.match(resultAction)) {
			// Otherwise "Back" would say that the guest's own dates are taken
			clearDates();
			navigate('/my-bookings');
		} else {
			// Here the form shows it, so the page must not show it a second time
			dispatch(clearBookingsError());
			setError('root', { message: resultAction.payload ?? t('booking.createError') });
		}
	};

	return (
		<form onSubmit={handleSubmit(onSubmit)} className="booking-form">
			{bookedDatesFailed && <Notification message={t('booking.bookedDatesError')} type="info" />}

			{takenDates.length > 0 && (
				<Notification
					message={t('booking.datesTaken', { dates: takenDates.map(formatDay).join(' – ') })}
					type="info"
					scrollIntoView
				/>
			)}

			<BookingDateField
				id="check-in-date"
				name="checkInDate"
				control={control}
				label={t('booking.checkInDate')}
				className="form-group"
				minDate={first}
				maxDate={last}
				excludeDates={bookedNights}
				onPick={handleCheckIn}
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

			<GuestsField maxGuests={maxGuests} field={register('guests', { valueAsNumber: true })} />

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

			{isAuthenticated ? (
				<button type="submit" className="btn-primary" disabled={createStatus === 'loading'}>
					{createStatus === 'loading' ? t('booking.booking') : t('booking.bookNow')}
				</button>
			) : (
				<Link to="/login" state={signInState} className="btn btn-primary">
					{t('booking.signInToBook')}
				</Link>
			)}
		</form>
	);
};

export default BookingForm;
