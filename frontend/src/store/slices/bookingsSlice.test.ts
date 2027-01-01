import { configureStore } from '@reduxjs/toolkit';
import { expect, it } from 'vitest';
import bookingsReducer, { clearBookingsError } from './bookingsSlice';

const createTestStore = () => configureStore({ reducer: { bookings: bookingsReducer } });

it('a new try removes the old error', () => {
	const { dispatch, getState } = createTestStore();
	expect(getState().bookings).toEqual({ createStatus: 'idle', error: null });
	dispatch({
		type: 'bookings/createBooking/rejected',
		payload: 'Selected dates are not available',
	});
	expect(getState().bookings).toEqual({
		createStatus: 'failed',
		error: 'Selected dates are not available',
	});
	dispatch({ type: 'bookings/createBooking/pending' });
	expect(getState().bookings).toEqual({ createStatus: 'loading', error: null });
	dispatch({ type: 'bookings/createBooking/fulfilled', payload: { id: 1 } });
	expect(getState().bookings).toEqual({ createStatus: 'succeeded', error: null });
});

it('the error can be closed', () => {
	const { dispatch, getState } = createTestStore();
	dispatch({ type: 'bookings/createBooking/rejected', payload: 'No answer' });
	dispatch(clearBookingsError());
	expect(getState().bookings.error).toBeNull();
});
