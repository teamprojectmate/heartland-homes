import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import bookingsService from '../../api/bookings/bookingsService';
import type { Booking, CreateBookingPayload, PaginatedResponse } from '../../types';
import { getApiErrorMessage, MAY_BE_DONE } from '../../utils/accommodationPayload';

type BookingsState = {
	bookings: Booking[];
	/** Loading of a list. */
	status: string;
	createStatus: string;
	/** A failed load: stays on the page until the next try. */
	loadError: string | null;
	/** A failed action: shown over the page. */
	error: string | null;
	page: number;
	totalPages: number;
	totalElements: number;
};

const initialState: BookingsState = {
	bookings: [],
	status: 'idle',
	createStatus: 'idle',
	loadError: null,
	error: null,
	page: 0,
	totalPages: 0,
	totalElements: 0,
};

function updatePageState(state: BookingsState, payload: PaginatedResponse<Booking>) {
	state.bookings = payload.content;
	state.page = payload.page;
	state.totalPages = payload.totalPages;
	state.totalElements = payload.totalElements;
}

function removeBooking(state: BookingsState, id: number) {
	state.bookings = state.bookings.filter((b) => b.id !== id);
	state.totalElements = Math.max(0, state.totalElements - 1);
	state.totalPages = Math.ceil(state.totalElements / 5);
}

// Create booking
export const createBooking = createAsyncThunk<
	Booking,
	CreateBookingPayload,
	{ rejectValue: string }
>('bookings/createBooking', async (bookingData, { rejectWithValue }) => {
	try {
		return await bookingsService.createBooking(bookingData);
	} catch (err: unknown) {
		return rejectWithValue(getApiErrorMessage(err, 'Failed to create booking', MAY_BE_DONE));
	}
});

//  Fetch all bookings (admin)
export const fetchBookings = createAsyncThunk(
	'bookings/fetchBookings',
	async (
		// biome-ignore lint/suspicious/noConfusingVoidType: RTK requires void for optional thunk args
		args: { page?: number; size?: number; userId?: number; status?: string } | void,
		{ rejectWithValue },
	) => {
		const { page = 0, size = 10, userId, status } = args || {};
		try {
			return await bookingsService.fetchBookings(page, size, userId, status);
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to fetch bookings'));
		}
	},
);

//  Fetch my bookings (current user)
export const fetchMyBookings = createAsyncThunk(
	'bookings/fetchMyBookings',
	// biome-ignore lint/suspicious/noConfusingVoidType: RTK requires void for optional thunk args
	async (args: { page?: number; size?: number } | void, { rejectWithValue }) => {
		const { page = 0, size = 5 } = args || {};
		try {
			return await bookingsService.fetchMyBookings(page, size);
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to fetch my bookings'));
		}
	},
);

// Change booking status (admin)
export const changeBookingStatus = createAsyncThunk(
	'bookings/changeBookingStatus',
	async (
		{ booking, status }: { booking: Pick<Booking, 'id'>; status: string },
		{ rejectWithValue },
	) => {
		try {
			// Send only the status: resending dates re-ran date validation and blocked completing past bookings
			const response = await bookingsService.updateBookingStatus(booking.id, status);
			return response;
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to update booking status'));
		}
	},
);

// Cancel booking (user)
export const cancelBooking = createAsyncThunk<number, number, { rejectValue: string }>(
	'bookings/cancelBooking',
	async (id, { rejectWithValue }) => {
		try {
			await bookingsService.cancelBooking(id);
			return id;
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to cancel booking'));
		}
	},
);

//  Delete booking (admin)
export const deleteBooking = createAsyncThunk<number, number, { rejectValue: string }>(
	'bookings/deleteBooking',
	async (id, { rejectWithValue }) => {
		try {
			await bookingsService.deleteBooking(id);
			return id;
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to delete booking'));
		}
	},
);

const bookingsSlice = createSlice({
	name: 'bookings',
	initialState,
	reducers: {
		setPage: (state, action) => {
			state.page = action.payload;
		},
		clearBookingsError: (state) => {
			state.error = null;
		},
	},
	extraReducers: (builder) => {
		builder
			// Create booking
			.addCase(createBooking.pending, (state) => {
				state.createStatus = 'loading';
				state.error = null;
			})
			.addCase(createBooking.fulfilled, (state, action) => {
				state.createStatus = 'succeeded';
				state.bookings.push(action.payload);
				state.totalElements += 1;
				state.totalPages = Math.ceil(state.totalElements / 5);
			})
			.addCase(createBooking.rejected, (state, { payload }) => {
				state.createStatus = 'failed';
				state.error = (payload as string) ?? null;
			})
			// Fetch bookings (admin)
			.addCase(fetchBookings.pending, (state) => {
				state.status = 'loading';
				state.loadError = null;
			})
			.addCase(fetchBookings.fulfilled, (state, action) => {
				state.status = 'succeeded';
				updatePageState(state, action.payload);
			})
			.addCase(fetchBookings.rejected, (state, { payload }) => {
				state.status = 'failed';
				state.loadError = (payload as string) ?? null;
			})
			// Fetch my bookings
			.addCase(fetchMyBookings.pending, (state) => {
				state.status = 'loading';
				state.loadError = null;
			})
			.addCase(fetchMyBookings.fulfilled, (state, action) => {
				state.status = 'succeeded';
				updatePageState(state, action.payload);
			})
			.addCase(fetchMyBookings.rejected, (state, { payload }) => {
				state.status = 'failed';
				state.loadError = (payload as string) ?? null;
			})
			// Change status
			.addCase(changeBookingStatus.fulfilled, (state, action) => {
				const idx = state.bookings.findIndex((b) => b.id === action.payload.id);
				if (idx !== -1) state.bookings[idx] = action.payload;
			})
			// Cancel booking — update status, don't remove
			.addCase(cancelBooking.fulfilled, (state, action) => {
				const idx = state.bookings.findIndex((b) => b.id === action.payload);
				if (idx !== -1) state.bookings[idx].status = 'CANCELED';
			})
			// Delete booking — remove from list
			.addCase(deleteBooking.fulfilled, (state, action) => {
				removeBooking(state, action.payload);
			});
	},
});

export { changeBookingStatus as updateBookingStatus };
export const { setPage, clearBookingsError } = bookingsSlice.actions;
export default bookingsSlice.reducer;
