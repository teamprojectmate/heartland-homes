import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';
import bookingsReducer from './bookingsSlice';

const createTestStore = () =>
	configureStore({
		reducer: { bookings: bookingsReducer },
	});

const mockBooking = {
	id: 1,
	accommodationId: 10,
	userId: 100,
	checkInDate: '2026-06-01',
	checkOutDate: '2026-06-05',
	status: 'PENDING',
};

const loadBookings = (store: ReturnType<typeof createTestStore>) => {
	store.dispatch({
		type: 'bookings/fetchMyBookings/fulfilled',
		payload: { content: [mockBooking], totalPages: 1, totalElements: 1 },
	});
};

describe('bookingsSlice', () => {
	describe('initial state', () => {
		it('should have empty bookings and idle status', () => {
			const store = createTestStore();
			const state = store.getState().bookings;

			expect(state.bookings).toEqual([]);
			expect(state.status).toBe('idle');
			expect(state.error).toBeNull();
		});
	});

	describe('fetchMyBookings', () => {
		it('pending should set loading', () => {
			const store = createTestStore();
			store.dispatch({ type: 'bookings/fetchMyBookings/pending' });

			expect(store.getState().bookings.status).toBe('loading');
		});

		it('fulfilled should store user bookings', () => {
			const store = createTestStore();
			store.dispatch({
				type: 'bookings/fetchMyBookings/fulfilled',
				payload: { content: [mockBooking], totalPages: 1, totalElements: 1 },
			});

			expect(store.getState().bookings.bookings).toEqual([mockBooking]);
			expect(store.getState().bookings.status).toBe('succeeded');
		});

		it('rejected should set error', () => {
			const store = createTestStore();
			store.dispatch({
				type: 'bookings/fetchMyBookings/rejected',
				payload: 'Failed to load your bookings',
			});

			expect(store.getState().bookings.loadError).toBe('Failed to load your bookings');
		});
	});

	describe('createBooking', () => {
		it('pending should set loading', () => {
			const store = createTestStore();
			store.dispatch({ type: 'bookings/createBooking/rejected', payload: 'Old error' });
			store.dispatch({ type: 'bookings/createBooking/pending' });

			expect(store.getState().bookings.createStatus).toBe('loading');
			expect(store.getState().bookings.error).toBeNull();
		});

		it('fulfilled should add booking to list', () => {
			const store = createTestStore();
			store.dispatch({ type: 'bookings/createBooking/fulfilled', payload: mockBooking });

			expect(store.getState().bookings.bookings).toContainEqual(mockBooking);
			expect(store.getState().bookings.createStatus).toBe('succeeded');
		});

		it('should not change the state of the list', () => {
			const store = createTestStore();
			store.dispatch({ type: 'bookings/fetchMyBookings/pending' });
			store.dispatch({ type: 'bookings/createBooking/rejected', payload: 'No answer' });

			expect(store.getState().bookings.status).toBe('loading');
		});

		it('rejected should set error', () => {
			const store = createTestStore();
			store.dispatch({
				type: 'bookings/createBooking/rejected',
				payload: 'Selected dates are not available',
			});

			expect(store.getState().bookings.error).toBe('Selected dates are not available');
			expect(store.getState().bookings.createStatus).toBe('failed');
		});
	});

	describe('cancelBooking', () => {
		it('fulfilled keeps the booking and takes the whole answer', () => {
			const store = createTestStore();
			loadBookings(store);

			const answer = { ...mockBooking, status: 'CANCELED', payment: { status: 'REFUNDED' } };
			store.dispatch({ type: 'bookings/cancelBooking/fulfilled', payload: answer });

			expect(store.getState().bookings.bookings).toEqual([answer]);
		});
	});

	describe('deleteBooking', () => {
		it('fulfilled should remove booking from list', () => {
			const store = createTestStore();
			loadBookings(store);

			store.dispatch({ type: 'bookings/deleteBooking/fulfilled', payload: 1 });

			expect(store.getState().bookings.bookings).toHaveLength(0);
		});
	});

	describe('reducers', () => {
		it('setPage should update page number', () => {
			const store = createTestStore();
			store.dispatch({ type: 'bookings/setPage', payload: 2 });

			expect(store.getState().bookings.page).toBe(2);
		});
	});

	describe('pagination', () => {
		it('keeps the page number returned by the API (NestJS `page`)', () => {
			const store = createTestStore();
			store.dispatch({
				type: 'bookings/fetchMyBookings/fulfilled',
				payload: { content: [mockBooking], page: 2, totalPages: 3, totalElements: 11 },
			});

			const state = store.getState().bookings;
			expect(state.page).toBe(2);
			expect(state.totalPages).toBe(3);
		});
	});
});
