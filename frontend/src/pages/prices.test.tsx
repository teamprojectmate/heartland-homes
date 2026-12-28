import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import BookingCard from '../components/booking/BookingCard';
import * as isMobile from '../hooks/useIsMobile';
import i18n from '../i18n';
import accommodationsReducer from '../store/slices/accommodationsSlice';
import authReducer from '../store/slices/authSlice';
import bookingsReducer from '../store/slices/bookingsSlice';
import paymentsReducer from '../store/slices/paymentsSlice';
import userReducer from '../store/slices/userSlice';
import AccommodationDetails from './Accommodations/AccommodationDetails';
import Accommodations from './Accommodations/Accommodations';
import MyAccommodations from './Accommodations/MyAccommodations';
import AdminAccommodations from './Admin/AdminAccommodations';
import AdminBookingDetails from './Admin/AdminBookingDetails';
import AdminBookings from './Admin/AdminBookings';
import AdminPayments from './Admin/AdminPayments';
import BookingDetails from './BookingDetails';
import MyBookings from './User/MyBookings';
import Payment from './User/Payment';
import PaymentsList from './User/PaymentsList';

vi.mock('../components/BaseMap', () => ({ default: () => null }));

const listing = {
	id: 1,
	name: 'House',
	type: 'HOUSE',
	city: 'Kyiv',
	amenities: [],
	dailyRate: 1500,
	status: 'PERMITTED',
};
const dates = { checkInDate: '2099-06-01', checkOutDate: '2099-06-05' };
const booking = { id: 1, accommodationId: 1, accommodation: listing, ...dates, status: 'PENDING' };
const payment = { id: 1, bookingId: 1, amount: 2750.5, status: 'PENDING', booking };
const page = <T,>(content: T[]) => ({ content, page: 0, totalPages: 1, totalElements: 1 });

const answers: Record<string, unknown> = {
	'/accommodations': page([listing]),
	'/accommodations/me': [listing],
	'/accommodations/search': page([listing]),
	'/accommodations/1': listing,
	'/accommodations/1/booked-dates': [],
	'/bookings': page([booking]),
	'/bookings/my': page([booking]),
	'/bookings/1': booking,
	'/payments': page([payment]),
	'/users': [],
};

const open = (element: ReactElement, path = '/:id') => {
	const store = configureStore({
		reducer: {
			auth: authReducer,
			accommodations: accommodationsReducer,
			bookings: bookingsReducer,
			payments: paymentsReducer,
			user: userReducer,
		},
		preloadedState: {
			auth: {
				...authReducer(undefined, { type: 'init' }),
				isAuthenticated: true,
				user: { id: 1, cleanRole: 'MANAGER' },
			} as unknown as ReturnType<typeof authReducer>,
		},
	});
	return render(
		<Provider store={store}>
			<MemoryRouter initialEntries={['/1']}>
				<Routes>
					<Route path={path} element={element} />
				</Routes>
			</MemoryRouter>
		</Provider>,
	).container;
};

beforeEach(() => {
	vi.spyOn(isMobile, 'useIsMobile').mockReturnValue(false);
	vi.spyOn(api, 'get').mockImplementation(async (url) => {
		const path = url.split('?')[0] as string;
		if (!(path in answers)) throw new Error(`No answer for ${path}`);
		return { data: answers[path] };
	});
});
afterEach(async () => {
	cleanup();
	vi.restoreAllMocks();
	await i18n.changeLanguage('en');
});

/** Every piece of text on its own: a price printed in two pieces is not a formatted one. */
const textsIn = (page: HTMLElement) => {
	const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
	const texts: string[] = [];
	while (walker.nextNode())
		texts.push(walker.currentNode.textContent?.replace(/\u00a0/g, ' ') ?? '');
	return texts;
};

const NIGHT = { en: '1 500 UAH', uk: '1 500 грн' };
const STAY = { en: '6 000 UAH', uk: '6 000 грн' };
const PAID = { en: '2 750.50 UAH', uk: '2 750,50 грн' };

it.each([
	['listings', Accommodations, false, NIGHT, 1],
	['listing', AccommodationDetails, false, NIGHT, 1],
	['own listings', MyAccommodations, false, NIGHT, 1],
	['own bookings', MyBookings, false, STAY, 1],
	['booking', BookingDetails, false, STAY, 2],
	['own payments', PaymentsList, false, PAID, 1],
	['listings of the manager', AdminAccommodations, false, NIGHT, 1],
	['listings of the manager on a phone', AdminAccommodations, true, NIGHT, 1],
	['bookings of the manager', AdminBookings, false, STAY, 1],
	['bookings of the manager on a phone', AdminBookings, true, STAY, 1],
	['booking of the manager', AdminBookingDetails, false, STAY, 1],
	['payments of the manager', AdminPayments, false, PAID, 1],
])('%s: every price is written one way', async (_, Page, phone, price, times) => {
	vi.mocked(isMobile.useIsMobile).mockReturnValue(phone);
	const page = open(<Page />);
	const pricesOnPage = () => textsIn(page).filter((text) => /(?:UAH|грн|₴)$/.test(text));

	await waitFor(() => expect(pricesOnPage()).toEqual(Array(times).fill(price.en)));
	await act(() => i18n.changeLanguage('uk'));
	await waitFor(() => expect(pricesOnPage()).toEqual(Array(times).fill(price.uk)));
});

it('a booking card without a price shows a dash', () => {
	const page = open(<BookingCard booking={{ ...booking, totalPrice: undefined } as never} />);
	expect(page.querySelector('.booking-card-price')).toHaveTextContent(/^—$/);
});

describe('checkout', () => {
	const amount = async (answer: object) => {
		vi.mocked(api.get).mockResolvedValue({ data: { ...booking, ...answer } });
		const page = open(<Payment />, '/:bookingId');
		await waitFor(() => expect(page.querySelector('.payment-amount')).not.toBeNull());
		return page
			.querySelector('.payment-amount')
			?.textContent?.replace(/\u00a0/g, ' ')
			.trim();
	};

	it('shows the amount the server charges, else the price of the stay', async () => {
		expect(await amount({ payment })).toBe(PAID.en);
		cleanup();
		expect(await amount({})).toBe(STAY.en);
		cleanup();
		await i18n.changeLanguage('uk');
		expect(await amount({ payment })).toBe(PAID.uk);
	});

	it('shows a dash, not zero, when the price is unknown', async () => {
		expect(await amount({ accommodation: null })).toBe('—');
	});
});
