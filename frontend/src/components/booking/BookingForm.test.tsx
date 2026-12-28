import { configureStore } from '@reduxjs/toolkit';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getBookedDates } from '../../api/accommodations/accommodationService';
import bookingsService from '../../api/bookings/bookingsService';
import authReducer from '../../store/slices/authSlice';
import bookingsReducer from '../../store/slices/bookingsSlice';
import type { Accommodation } from '../../types';
import BookingForm from './BookingForm';

vi.mock(import('react-i18next'), async (importOriginal) => ({
	...(await importOriginal()),
	useTranslation: (() => ({
		// mirror i18next: a missing key falls back to defaultValue when one is given
		t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
		i18n: { language: 'en' },
	})) as never,
}));

const navigate = vi.fn();
vi.mock(import('react-router-dom'), async (importOriginal) => ({
	...(await importOriginal()),
	useNavigate: () => navigate,
}));

vi.mock('../../api/accommodations/accommodationService', () => ({
	getBookedDates: vi.fn(),
}));

vi.mock('../../api/bookings/bookingsService', () => ({
	default: { createBooking: vi.fn() },
}));

const accommodation = { id: 7, dailyRate: 100 } as Accommodation;

const renderForm = (listing = accommodation) => {
	const store = configureStore({
		reducer: { auth: authReducer, bookings: bookingsReducer },
		preloadedState: {
			auth: { ...authReducer(undefined, { type: 'init' }), isAuthenticated: true },
		},
	});
	const view = render(
		<Provider store={store}>
			<MemoryRouter>
				<BookingForm accommodation={listing} />
			</MemoryRouter>
		</Provider>,
	);
	return { ...view, store };
};

const pickDates = async () => {
	const user = userEvent.setup();
	await user.type(screen.getByLabelText('booking.checkInDate'), '06 Oct 2030');
	await user.type(screen.getByLabelText('booking.checkOutDate'), '09 Oct 2030');
	return user;
};

const book = async () => {
	const user = await pickDates();
	await user.click(screen.getByRole('button', { name: 'booking.bookNow' }));
};

describe('BookingForm', () => {
	const originalTz = process.env.TZ;

	beforeAll(() => {
		process.env.TZ = 'Europe/Kyiv';
	});

	afterAll(() => {
		process.env.TZ = originalTz;
	});

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('warns the user when booked dates cannot be loaded', async () => {
		vi.mocked(getBookedDates).mockRejectedValue(new Error('network'));

		renderForm();

		expect(await screen.findByText('booking.bookedDatesError')).toBeInTheDocument();
	});

	it('shows the price of the whole stay', async () => {
		vi.mocked(getBookedDates).mockResolvedValue([]);

		renderForm({ ...accommodation, dailyRate: 1500 });
		await pickDates();

		expect(await screen.findByText('4 500 UAH')).toBeInTheDocument();
	});

	it('sends the selected calendar days without a time zone shift', async () => {
		vi.mocked(getBookedDates).mockResolvedValue([]);
		vi.mocked(bookingsService.createBooking).mockResolvedValue({ id: 1 } as never);

		renderForm();
		await book();

		await waitFor(() =>
			expect(bookingsService.createBooking).toHaveBeenCalledWith({
				accommodationId: 7,
				checkInDate: '2030-10-06',
				checkOutDate: '2030-10-09',
			}),
		);
		await waitFor(() => expect(navigate).toHaveBeenCalledWith('/my-bookings'));
	});

	describe('when the server does not answer a booking', () => {
		const MAY_BE_DONE = 'No answer, the booking may exist';
		let failBooking: (err: unknown) => void;

		beforeEach(() => {
			vi.mocked(getBookedDates).mockResolvedValue([]);
			vi.mocked(bookingsService.createBooking).mockReturnValue(
				new Promise((_, reject) => {
					failBooking = reject;
				}),
			);
		});

		it('warns in the form that the booking may exist, and not a second time on the page', async () => {
			const { store } = renderForm();
			await book();
			failBooking(new AxiosError('timeout', 'ECONNABORTED'));

			expect(await screen.findByText(MAY_BE_DONE)).toBeInTheDocument();
			expect(store.getState().bookings.error).toBeNull();
		});

		it('does not pull a visitor who has moved on to "My bookings"', async () => {
			let finishBooking = (_: unknown) => {};
			vi.mocked(bookingsService.createBooking).mockReturnValue(
				new Promise((resolve) => {
					finishBooking = resolve as typeof finishBooking;
				}),
			);
			const { store, unmount } = renderForm();
			await book();
			unmount();
			finishBooking({ id: 1 });

			await waitFor(() => expect(store.getState().bookings.createStatus).toBe('succeeded'));
			expect(navigate).not.toHaveBeenCalled();
		});

		it('leaves the warning to the page when the form is already closed', async () => {
			const { store, unmount } = renderForm();
			await book();
			unmount();
			failBooking(new AxiosError('timeout', 'ECONNABORTED'));

			await waitFor(() => expect(store.getState().bookings.error).toBe(MAY_BE_DONE));
		});
	});
});
