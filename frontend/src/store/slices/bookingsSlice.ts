import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { createBooking as createBookingService } from '../../api/bookings/bookingsService';
import type { Booking, CreateBookingPayload } from '../../types';
import { getApiErrorMessage, MAY_BE_DONE } from '../../utils/accommodationPayload';

type BookingsState = {
	createStatus: string;
	/** A failed action: shown over the page. */
	error: string | null;
};

const initialState: BookingsState = {
	createStatus: 'idle',
	error: null,
};

export const createBooking = createAsyncThunk<
	Booking,
	CreateBookingPayload,
	{ rejectValue: string }
>('bookings/createBooking', async (bookingData, { rejectWithValue }) => {
	try {
		return await createBookingService(bookingData);
	} catch (err: unknown) {
		return rejectWithValue(getApiErrorMessage(err, 'Failed to create booking', MAY_BE_DONE));
	}
});

const bookingsSlice = createSlice({
	name: 'bookings',
	initialState,
	reducers: {
		clearBookingsError: (state) => {
			state.error = null;
		},
	},
	extraReducers: (builder) => {
		builder
			.addCase(createBooking.pending, (state) => {
				state.createStatus = 'loading';
				state.error = null;
			})
			.addCase(createBooking.fulfilled, (state) => {
				state.createStatus = 'succeeded';
			})
			.addCase(createBooking.rejected, (state, { payload }) => {
				state.createStatus = 'failed';
				state.error = payload ?? null;
			});
	},
});

export const { clearBookingsError } = bookingsSlice.actions;
export default bookingsSlice.reducer;
