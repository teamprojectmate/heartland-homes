import '../i18n';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import { store } from '../store/store';
import { answerQuestion } from '../test/answerQuestion';
import AccommodationDetails from './Accommodations/AccommodationDetails';
import BookingDetails from './BookingDetails';
import Payment from './User/Payment';

vi.mock('../components/BaseMap', () => ({ default: () => null }));

it('a late answer to "Try again" does not replace another listing', async () => {
	const listing = (id: number) => ({
		data: { id, name: `Hotel ${id}`, type: 'HOTEL', city: 'Kyiv', amenities: [], dailyRate: 1 },
	});
	let answerRetry = () => {};
	vi.spyOn(api, 'get')
		.mockRejectedValueOnce(new Error('broken'))
		.mockReturnValueOnce(
			new Promise((resolve) => {
				answerRetry = () => resolve(listing(1));
			}),
		)
		.mockResolvedValueOnce(listing(2));
	render(
		<Provider store={store}>
			<MemoryRouter initialEntries={['/1']}>
				<Link to="/2">another</Link>
				<Routes>
					<Route path="/:id" element={<AccommodationDetails />} />
				</Routes>
			</MemoryRouter>
		</Provider>,
	);

	await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
	await userEvent.click(screen.getByRole('link', { name: 'another' }));
	expect(await screen.findByText('Hotel 2')).toBeInTheDocument();
	await act(async () => answerRetry());

	expect(screen.getByText('Hotel 2')).toBeInTheDocument();
});

describe('an action answered after the visitor has moved on', () => {
	const CHECKOUT = 'https://checkout.stripe.com/c/pay/1';
	const realLocation = window.location;
	const location = { href: '' };

	beforeEach(() => {
		location.href = '';
		vi.stubGlobal('location', location);
	});
	afterEach(() => {
		vi.stubGlobal('location', realLocation);
		vi.restoreAllMocks();
	});

	const days = {
		createdAt: new Date().toISOString(),
		checkInDate: '2099-05-01',
		checkOutDate: '2099-05-04',
	};
	const openBooking = async (status: string) => {
		vi.spyOn(api, 'get').mockImplementation(async (url) => ({
			data: {
				id: Number(url.split('/').pop()),
				status,
				...days,
				accommodation: { name: `Hotel ${url.split('/').pop()}`, city: 'Kyiv', dailyRate: 1 },
			},
		}));
		render(
			<Provider store={store}>
				<MemoryRouter initialEntries={['/payment/1']}>
					<Link to="/payment/2">another payment</Link>
					<Link to="/my-bookings">all bookings</Link>
					<Link to="/bookings/1">first booking</Link>
					<Link to="/bookings/2">another booking</Link>
					<Routes>
						<Route path="/payment/:bookingId" element={<Payment />} />
						<Route path="/bookings/:id" element={<BookingDetails />} />
						<Route path="/my-bookings" element={<p>the list</p>} />
					</Routes>
				</MemoryRouter>
			</Provider>,
		);
		await screen.findByText(/Hotel 1/);
	};
	const goTo = async (link: string, text: RegExp) => {
		await userEvent.click(screen.getByRole('link', { name: link }));
		await screen.findByText(text);
	};
	const holdAnswer = (method: 'post' | 'put' | 'delete', data: unknown) => {
		let answer = () => {};
		vi.spyOn(api, method).mockReturnValue(
			new Promise((resolve) => {
				answer = () => resolve({ data });
			}),
		);
		return () => act(async () => answer());
	};

	it('opens the checkout while its page is open', async () => {
		const answer = holdAnswer('post', { bookingId: 1, sessionUrl: CHECKOUT });
		await openBooking('PENDING');
		await userEvent.click(screen.getByRole('button', { name: /Pay/ }));
		expect(screen.getByRole('button', { name: 'Processing...' })).toBeDisabled();
		await answer();

		await waitFor(() => expect(location.href).toBe(CHECKOUT));
	});

	it('asks the server again after a lost answer, although the page has a saved address', async () => {
		vi.spyOn(api, 'post')
			.mockRejectedValueOnce(new Error('no answer'))
			.mockResolvedValueOnce({ data: { bookingId: 1, sessionUrl: CHECKOUT } });
		await openBooking('PENDING');
		vi.mocked(api.get).mockResolvedValue({
			data: {
				id: 1,
				status: 'PENDING',
				...days,
				payment: { status: 'PENDING', sessionUrl: `${CHECKOUT}-closed` },
			},
		});
		await userEvent.click(screen.getByRole('button', { name: /Pay/ }));
		await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
		await userEvent.click(await screen.findByRole('button', { name: /Pay/ }));

		await waitFor(() => expect(location.href).toBe(CHECKOUT));
		expect(api.post).toHaveBeenCalledTimes(2);
		// The API refuses fields that it does not know
		expect(api.post).toHaveBeenLastCalledWith('/payments', { bookingId: 1 });
	});

	it.each([
		['another site', 'https://checkout.stripe.com.evil.test/1'],
		['no encryption', 'http://checkout.stripe.com/1'],
		['no address', undefined],
	])('opens only the page of Stripe: %s', async (_, sessionUrl) => {
		vi.spyOn(api, 'post').mockResolvedValue({ data: { bookingId: 1, sessionUrl } });
		await openBooking('PENDING');
		await userEvent.click(screen.getByRole('button', { name: /Pay/ }));
		await waitFor(() =>
			expect(store.getState().payments.error).toBe('Payment service temporarily unavailable'),
		);

		expect(location.href).toBe('');
	});

	it.each([
		['another payment', /Hotel 2/],
		['all bookings', /the list/],
	])('does not open the checkout from another page: %s', async (link, text) => {
		const answer = holdAnswer('post', { bookingId: 1, sessionUrl: CHECKOUT });
		await openBooking('PENDING');
		await userEvent.click(screen.getByRole('button', { name: /Pay/ }));
		await goTo(link, text);
		await answer();

		expect(location.href).toBe('');
	});

	it('does not mark another booking as canceled', async () => {
		const answer = holdAnswer('put', {});
		await openBooking('PENDING');
		await goTo('first booking', /Hotel 1/);
		await userEvent.click(screen.getByRole('button', { name: /Cancel/ }));
		await answerQuestion('yes');
		await goTo('another booking', /Hotel 2/);
		await answer();

		expect(screen.getByRole('button', { name: /Cancel/ })).toBeInTheDocument();
	});

	it('does not show the error of another booking', async () => {
		vi.spyOn(api, 'put').mockRejectedValue(new Error('broken'));
		await openBooking('PENDING');
		await goTo('first booking', /Hotel 1/);
		await userEvent.click(screen.getByRole('button', { name: /Cancel/ }));
		await answerQuestion('yes');
		await screen.findByRole('alert');
		await goTo('another booking', /Hotel 2/);

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('does not leave another booking for the list', async () => {
		const answer = holdAnswer('delete', {});
		await openBooking('CANCELED');
		await goTo('first booking', /Hotel 1/);
		await userEvent.click(screen.getByRole('button', { name: /Delete/ }));
		await answerQuestion('yes');
		await goTo('another booking', /Hotel 2/);
		await answer();

		expect(screen.getByText('Hotel 2')).toBeInTheDocument();
	});
});
