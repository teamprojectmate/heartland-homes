import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import BookingCard from '../components/booking/BookingCard';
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
// Not 4 nights × 1 500: the price of the listing has changed after the booking
const booking = {
	id: 1,
	accommodationId: 1,
	accommodation: listing,
	...dates,
	status: 'PENDING',
	totalPrice: 5199.96,
};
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
	'/users': page([]),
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
				session: 'signedIn' as const,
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
const STAY = { en: '5 199.96 UAH', uk: '5 199,96 грн' };
const UNKNOWN = '—';
const PAID = { en: '2 750.50 UAH', uk: '2 750,50 грн' };

it.each([
	['listings', Accommodations, NIGHT, 1],
	['listing', AccommodationDetails, NIGHT, 1],
	['own listings', MyAccommodations, NIGHT, 1],
	['own bookings', MyBookings, STAY, 1],
	['booking', BookingDetails, STAY, 2],
	['own payments', PaymentsList, PAID, 1],
	['listings of the manager', AdminAccommodations, NIGHT, 1],
	['bookings of the manager', AdminBookings, STAY, 1],
	['booking of the manager', AdminBookingDetails, STAY, 1],
	['payments of the manager', AdminPayments, PAID, 1],
])('%s: every price is written one way', async (_, Page, price, times) => {
	const page = open(<Page />);
	const pricesOnPage = () => textsIn(page).filter((text) => /(?:UAH|грн|₴)$/.test(text));

	await waitFor(() => expect(pricesOnPage()).toEqual(Array(times).fill(price.en)));
	await act(() => i18n.changeLanguage('uk'));
	await waitFor(() => expect(pricesOnPage()).toEqual(Array(times).fill(price.uk)));
});

it.each([
	['own bookings', MyBookings, '.booking-card-price'],
	['booking', BookingDetails, '.total-price .price'],
	['bookings of the manager', AdminBookings, 'td[data-label="Amount"]'],
	['booking of the manager', AdminBookingDetails, '.booking-details-content p:nth-child(3)'],
])('%s: without a saved total there is a dash, not a price of our own', async (_, Page, place) => {
	const old = { ...booking, totalPrice: undefined };
	vi.mocked(api.get).mockImplementation(async (url) => ({
		data: url === '/bookings/1' ? old : page([old]),
	}));
	const opened = open(<Page />);
	await waitFor(() => expect(opened.querySelector(place)).toHaveTextContent(UNKNOWN));
	expect(textsIn(opened).join(' ')).not.toContain('UAH');
});

it.each([
	['own bookings', MyBookings, '/bookings/my'],
	['bookings of the manager', AdminBookings, '/bookings'],
	['booking of the manager', AdminBookingDetails, '/bookings/1'],
])('%s: one request is enough', async (_, Page, address) => {
	const opened = open(<Page />);
	await waitFor(() => expect(textsIn(opened)).toContain(STAY.en));
	expect(vi.mocked(api.get).mock.calls.map(([url]) => url)).toEqual([address]);
});

it.each([
	['own bookings', MyBookings],
	['booking', BookingDetails],
	['own payments', PaymentsList],
	['checkout', Payment],
	['bookings of the manager', AdminBookings],
	['booking of the manager', AdminBookingDetails],
])('%s: the days are the same west of London', async (_, Page) => {
	vi.stubEnv('TZ', 'America/New_York');
	const opened = open(<Page />, Page === Payment ? '/:bookingId' : '/:id');
	await waitFor(() => expect(opened).toHaveTextContent('01 Jun 2099'));
	expect(opened).toHaveTextContent('05 Jun 2099');
	vi.unstubAllEnvs();
});

it.each([
	['own bookings', MyBookings, 'Awaiting confirmation'],
	['booking', BookingDetails, 'Awaiting confirmation'],
	['booking of the manager', AdminBookingDetails, 'Awaiting confirmation'],
])('%s: a paid booking is confirmed only by the API', async (_, Page, word) => {
	const paid = { ...booking, payment: { ...payment, status: 'PAID' } };
	vi.mocked(api.get).mockImplementation(async (url) => ({
		data: url === '/bookings/1' ? paid : page([paid]),
	}));
	const opened = open(<Page />);
	await waitFor(() => expect(opened.querySelector('.badge')).toHaveTextContent(word));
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

	it('shows the saved total, also after a canceled payment of another sum', async () => {
		expect(await amount({})).toBe(STAY.en);
		cleanup();
		expect(await amount({ payment: { ...payment, status: 'CANCELED' } })).toBe(STAY.en);
	});

	it('shows a dash, not zero, when the price is unknown', async () => {
		expect(await amount({ totalPrice: null })).toBe('—');
	});
});

describe('guests of a booking', () => {
	const pages: [string, () => ReactElement | null][] = [
		['own bookings', MyBookings],
		['booking', BookingDetails],
		['booking of the manager', AdminBookingDetails],
	];
	const openWith = async (Page: () => ReactElement | null, guests: unknown) => {
		const saved = { ...booking, guests };
		vi.mocked(api.get).mockImplementation(async (url) => ({
			data: url === '/bookings/1' ? saved : page([saved]),
		}));
		const opened = open(<Page />);
		await waitFor(() => expect(textsIn(opened)).toContain(STAY.en));
		return opened;
	};

	it.each(pages)('%s: the number is written', async (_, Page) => {
		expect(await openWith(Page, 3)).toHaveTextContent('Guests: 3');
		await act(() => i18n.changeLanguage('uk'));
		expect(document.body).toHaveTextContent('Гості: 3');
	});

	it.each(pages)('%s: an old booking has no line about guests', async (_, Page) => {
		expect(await openWith(Page, null)).not.toHaveTextContent('Guests');
	});
});
