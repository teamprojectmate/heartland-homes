import '../i18n';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AxiosError, type AxiosResponse } from 'axios';
import { Provider } from 'react-redux';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import { ASK_PAUSE_MS, ASK_TIMES } from '../hooks/usePaymentResult';
import i18n from '../i18n';
import { store } from '../store/store';
import { answerQuestion } from '../test/answerQuestion';
import BookingDetails from './BookingDetails';
import MyBookings from './User/MyBookings';
import PaymentCancel from './User/PaymentCancel';
import PaymentSuccess from './User/PaymentSuccess';

const NOW = new Date(2099, 4, 1, 12, 0);
const LONG_AFTER_MS = 60_000;
const minutes = (count: number) => new Date(NOW.getTime() + count * 60_000).toISOString();

const stay = (status: string, payment: object | null, fields: object = {}) => ({
	id: 1,
	status,
	createdAt: minutes(-10),
	checkInDate: '2099-06-01T00:00:00.000Z',
	checkOutDate: '2099-06-05T00:00:00.000Z',
	totalPrice: 599.97,
	accommodation: { id: 1, name: 'House', city: 'Kyiv', status: 'PERMITTED' },
	payment: payment && { id: 7, bookingId: 1, amount: 599.97, ...payment },
	...fields,
});
const refusal = (status: number, message: string) =>
	new AxiosError(message, undefined, undefined, undefined, {
		status,
		data: { message },
	} as AxiosResponse);

const open = (page: React.ReactElement, address = '/?bookingId=1') =>
	render(
		<Provider store={store}>
			<MemoryRouter initialEntries={[address]}>
				<Routes>
					<Route path="/:id?" element={page} />
				</Routes>
			</MemoryRouter>
		</Provider>,
	);
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const title = () => screen.getByRole('heading').textContent;

beforeEach(() => {
	vi.useFakeTimers({ now: NOW });
	vi.spyOn(api, 'get').mockRejectedValue(new Error('not expected'));
	vi.spyOn(api, 'post').mockRejectedValue(new Error('not expected'));
	vi.spyOn(api, 'put').mockRejectedValue(new Error('not expected'));
});
afterEach(async () => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
	await i18n.changeLanguage('en');
});

describe('back from Stripe after a payment', () => {
	const PAID_WORD = /completed successfully|confirmed your payment/;

	const answer = (payment: { status: string; refundFailedAt?: string }, booking = 'CONFIRMED') => {
		vi.mocked(api.post).mockResolvedValue({ data: payment });
		vi.mocked(api.get).mockResolvedValue({ data: stay(booking, payment) });
	};

	it('says "paid" only after the server does', async () => {
		answer({ status: 'PENDING' });
		open(<PaymentSuccess />);
		await pass(0);
		expect(title()).toBe('Checking the payment');
		expect(document.body).not.toHaveTextContent(PAID_WORD);

		answer({ status: 'PAID' });
		await pass(ASK_PAUSE_MS - 1);
		expect(title()).toBe('Checking the payment');
		await pass(1);
		expect(title()).toBe('Payment completed successfully!');
		expect(screen.getByRole('heading')).toHaveClass('success');
		expect(document.body).toHaveTextContent(/House.*599\.97/);
		expect(vi.mocked(api.post).mock.calls).toEqual(
			Array(2).fill(['/payments/check', { bookingId: 1 }]),
		);
		await pass(LONG_AFTER_MS);
		expect(api.post).toHaveBeenCalledTimes(2);
	});

	it.each([
		['the payment still waits', () => Promise.resolve({ data: { status: 'PENDING' } })],
		['Stripe is silent', () => Promise.reject(refusal(502, 'unavailable'))],
		['no answer at all', () => Promise.reject(new AxiosError('Network Error'))],
		['too many questions', () => Promise.reject(refusal(429, 'Too many requests'))],
	])('%s: asks five times, then only by a click', async (_, reply) => {
		vi.mocked(api.post).mockImplementation(reply);
		open(<PaymentSuccess />);
		await pass(LONG_AFTER_MS);
		expect(api.post).toHaveBeenCalledTimes(ASK_TIMES);
		expect(ASK_TIMES).toBe(5);
		expect(title()).toBe('The bank has not answered yet');
		// The booking may be canceled already, so nothing is promised
		expect(document.body).not.toHaveTextContent(/confirmed/);
		expect(document.body).not.toHaveTextContent(PAID_WORD);
		expect(screen.getByRole('link')).toHaveAttribute('href', '/my-payments');

		answer({ status: 'PAID' });
		fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
		expect(title()).toBe('Checking the payment');
		await pass(0);
		expect(title()).toBe('Payment completed successfully!');
	});

	it('a very slow server is not asked five times', async () => {
		vi.mocked(api.post).mockImplementation(
			() =>
				new Promise((_, reject) => {
					setTimeout(() => reject(new AxiosError('timeout')), 120_000);
				}),
		);
		open(<PaymentSuccess />);
		await pass(120_000);
		expect(title()).toBe('The bank has not answered yet');
		expect(api.post).toHaveBeenCalledTimes(1);
	});

	it('asks again when the payment is known and the booking did not load', async () => {
		answer({ status: 'PAID' });
		vi.mocked(api.get).mockRejectedValueOnce(new AxiosError('Network Error'));
		open(<PaymentSuccess />);
		await pass(0);
		expect(title()).toBe('Checking the payment');
		await pass(ASK_PAUSE_MS);
		expect(title()).toBe('Payment completed successfully!');
	});

	it.each([
		['CANCELED', { status: 'PAID' }, 'This booking is canceled', /goes back to your card/],
		['CANCELED', { status: 'REFUNDED' }, 'This booking is canceled', /was returned to your card/],
		[
			'CANCELED',
			{ status: 'PAID', refundFailedAt: minutes(-1) },
			'This booking is canceled',
			/returned another way/,
		],
		['PENDING', { status: 'FAILED' }, 'Payment is not finished', /did not go through/],
		['PENDING', { status: 'CANCELED' }, 'Payment is not finished', /did not go through/],
	])('booking %s, payment %j: never "paid"', async (booking, payment, heading, text) => {
		answer(payment, booking);
		open(<PaymentSuccess />);
		await pass(0);
		expect(title()).toBe(heading);
		expect(screen.getByRole('heading')).not.toHaveClass('success');
		expect(screen.getByRole('status')).toHaveTextContent(text);
		expect(document.body).not.toHaveTextContent(PAID_WORD);
	});

	it.each([
		[403, 'You can only view your own bookings'],
		[404, 'Payment not found'],
	])('a refusal %s ends the questions', async (status, message) => {
		vi.mocked(api.post).mockRejectedValue(refusal(status, message));
		open(<PaymentSuccess />);
		await pass(LONG_AFTER_MS);
		expect(document.body).toHaveTextContent(message);
		expect(api.post).toHaveBeenCalledTimes(1);
	});

	it.each(['/', '/?bookingId=', '/?bookingId=abc', '/?bookingId=-1', '/?bookingId=1.5'])(
		'%s asks nothing and does not say "paid"',
		async (address) => {
			open(<PaymentSuccess />, address);
			await pass(LONG_AFTER_MS);
			expect(document.body).toHaveTextContent('Could not load this booking');
			expect(api.post).not.toHaveBeenCalled();
		},
	);

	it('another address asks about its own booking', async () => {
		answer({ status: 'PENDING' });
		open(
			<>
				<Link to="/?bookingId=2">another booking</Link>
				<PaymentSuccess />
			</>,
		);
		await pass(0);
		fireEvent.click(screen.getByRole('link', { name: 'another booking' }));
		await pass(ASK_PAUSE_MS);
		expect(vi.mocked(api.post).mock.calls.map(([, body]) => body)).toEqual([
			{ bookingId: 1 },
			{ bookingId: 2 },
			{ bookingId: 2 },
		]);
	});

	it('stops asking after the guest has left', async () => {
		answer({ status: 'PENDING' });
		const { unmount } = open(<PaymentSuccess />);
		await pass(0);
		unmount();
		await pass(LONG_AFTER_MS);
		expect(api.post).toHaveBeenCalledTimes(1);
	});

	it('stops asking when the guest leaves before the answer', async () => {
		let reply = (_: unknown) => {};
		vi.mocked(api.post).mockReturnValue(
			new Promise((resolve) => {
				reply = resolve;
			}),
		);
		const { unmount } = open(<PaymentSuccess />);
		unmount();
		reply({ data: { status: 'PENDING' } });
		await pass(LONG_AFTER_MS);
		expect(api.post).toHaveBeenCalledTimes(1);
	});
});

describe('back from Stripe without a payment', () => {
	const openWith = async (booking: ReturnType<typeof stay>, language = 'en') => {
		await i18n.changeLanguage(language);
		vi.mocked(api.get).mockResolvedValue({ data: booking });
		open(<PaymentCancel />);
		await pass(0);
	};
	const WAITING = { status: 'PENDING', sessionUrl: 'https://checkout.stripe.com/1' };

	it('only reads the booking', async () => {
		await openWith(stay('PENDING', WAITING));
		expect(vi.mocked(api.get).mock.calls).toEqual([['/bookings/1']]);
		expect(api.post).not.toHaveBeenCalled();
		expect(api.put).not.toHaveBeenCalled();
	});

	it.each([
		['the page of Stripe closes later', { ...WAITING, expiresAt: minutes(25) }, '01 May, 12:25'],
		['the first 30 minutes end later', { ...WAITING, expiresAt: minutes(5) }, '01 May, 12:20'],
	])('says until when the booking is held: %s', async (_, payment, time) => {
		await openWith(stay('PENDING', payment));
		expect(title()).toBe('Payment is not finished');
		expect(document.body).toHaveTextContent(`We hold your booking until ${time}.`);
		expect(screen.getByRole('link', { name: 'Pay' })).toHaveAttribute('href', '/payment/1');
		expect(screen.getByRole('link', { name: /my bookings/ })).toHaveAttribute(
			'href',
			'/my-bookings',
		);
	});

	it('says the time in Ukrainian too', async () => {
		await openWith(stay('PENDING', { ...WAITING, expiresAt: minutes(25) }), 'uk');
		expect(document.body).toHaveTextContent(/Тримаємо ваше бронювання до 01 трав\., 12:25/);
	});

	it('a confirmed booking has no end time', async () => {
		await openWith(stay('CONFIRMED', WAITING));
		expect(document.body).toHaveTextContent('You can pay for it later');
		expect(screen.getByRole('link', { name: 'Pay' })).toBeVisible();
	});

	it.each([
		['paid', stay('CONFIRMED', { status: 'PAID' }), /already been paid/],
		['canceled', stay('CANCELED', { status: 'CANCELED' }), /canceled and cannot be paid/],
		['returned', stay('CANCELED', { status: 'REFUNDED' }), /canceled and cannot be paid/],
		['late', stay('PENDING', WAITING, { createdAt: minutes(-40) }), /can no longer be paid/],
	])('%s: no "Pay" and no promise to hold the dates', async (_, booking, text) => {
		await openWith(booking);
		expect(document.body).toHaveTextContent(text);
		expect(document.body).not.toHaveTextContent(/We hold|is not finished/);
		expect(screen.queryByRole('link', { name: 'Pay' })).not.toBeInTheDocument();
	});

	it('a booking that did not load can be loaded again', async () => {
		open(<PaymentCancel />);
		await pass(0);
		vi.mocked(api.get).mockResolvedValue({ data: stay('PENDING', WAITING) });
		fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
		await pass(0);
		expect(title()).toBe('Payment is not finished');
	});

	it('an address without a booking has nothing to load', async () => {
		open(<PaymentCancel />, '/');
		await pass(0);
		expect(document.body).toHaveTextContent('Could not load this booking');
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
		expect(api.get).not.toHaveBeenCalled();
	});
});

it.each([
	['own bookings', <MyBookings key="page" />, 'Cancel', 'CONFIRMED'],
	['the booking', <BookingDetails key="page" />, 'Repeat the refund', 'CANCELED'],
])('%s: "the refund is not finished" stays until it is closed', async (_, page, name, status) => {
	store.dispatch({ type: 'auth/setUser', payload: { id: 1, cleanRole: 'CUSTOMER' } });
	const booking = stay(status, { status: 'PAID' });
	vi.mocked(api.get).mockResolvedValue({ data: { ...booking, content: [booking], totalPages: 1 } });
	vi.mocked(api.put).mockResolvedValue({ data: stay('CANCELED', { status: 'PAID' }) });
	open(page, '/1');
	await pass(0);
	fireEvent.click(screen.getByRole('button', { name }));
	if (name === 'Cancel') await answerQuestion('yes');
	await pass(LONG_AFTER_MS);

	const notice = screen.getByRole('alert');
	expect(notice).toHaveTextContent('The refund is not finished yet');
	fireEvent.click(within(notice).getByRole('button', { name: 'Close' }));
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
