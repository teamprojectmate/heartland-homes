import '../i18n';
import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import PageWrapper from '../components/PageWrapper';
import accommodationsReducer from '../store/slices/accommodationsSlice';
import authReducer from '../store/slices/authSlice';
import bookingsReducer from '../store/slices/bookingsSlice';
import paymentsReducer from '../store/slices/paymentsSlice';
import userReducer from '../store/slices/userSlice';
import Accommodations from './Accommodations/Accommodations';
import MyAccommodations from './Accommodations/MyAccommodations';
import Login from './Auth/Login';
import Home from './Home';
import MyBookings from './User/MyBookings';
import PaymentsList from './User/PaymentsList';

const NOTIFICATION_MS = 3000;
const NOT_ANSWERING = /server is not answering/;
const NOTHING_FOUND = /No accommodations|No bookings|No payments|not registered any/;
const EMPTY_PAGE = { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 };

const open = (page: ReactElement, isAuthenticated = true) => {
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
				session: isAuthenticated ? ('signedIn' as const) : ('guest' as const),
				user: isAuthenticated ? { id: 1, cleanRole: 'CUSTOMER' } : null,
			},
		},
	});
	return render(
		<Provider store={store}>
			<MemoryRouter>
				<PageWrapper>{page}</PageWrapper>
			</MemoryRouter>
		</Provider>,
	);
};

const noAnswer = () => new AxiosError('Network Error', 'ERR_NETWORK');

describe('a server that does not answer', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it.each([
		['Home', <Home key="page" />],
		['Accommodations', <Accommodations key="page" />],
		['MyAccommodations', <MyAccommodations key="page" />],
		['MyBookings', <MyBookings key="page" />],
		['PaymentsList', <PaymentsList key="page" />],
	])('%s keeps the error with "Try again" and never says "nothing found"', async (_, page) => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		vi.spyOn(api, 'get').mockRejectedValue(noAnswer());
		open(page);
		expect(await screen.findByText(NOT_ANSWERING)).toBeInTheDocument();

		act(() => vi.advanceTimersByTime(2 * NOTIFICATION_MS));
		expect(screen.getByText(NOT_ANSWERING)).toBeInTheDocument();
		expect(screen.queryByText(NOTHING_FOUND)).not.toBeInTheDocument();

		vi.mocked(api.get).mockImplementation(async (url) => ({
			data: url === '/accommodations/me' ? [] : EMPTY_PAGE,
		}));
		fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
		expect(await screen.findByText(NOTHING_FOUND)).toBeInTheDocument();
		expect(screen.queryByText(NOT_ANSWERING)).not.toBeInTheDocument();
	});

	const signIn = async () => {
		await userEvent.type(screen.getByPlaceholderText('Email'), 'guest@example.com');
		await userEvent.type(screen.getByPlaceholderText('Password'), 'password');
		await userEvent.click(screen.getByRole('button', { name: 'Sign In' }));
	};

	it('sign-in does not blame the password', async () => {
		vi.spyOn(api, 'post').mockRejectedValue(noAnswer());
		open(<Login />, false);
		await signIn();

		expect(await screen.findByTestId('login-error')).toHaveTextContent(NOT_ANSWERING);
	});

	it('sign-in still tells about a wrong password', async () => {
		vi.spyOn(api, 'post').mockRejectedValue({
			response: { status: 401, data: { message: 'Invalid credentials' } },
		});
		open(<Login />, false);
		await signIn();

		expect(await screen.findByTestId('login-error')).toHaveTextContent('Invalid email or password');
	});
});
