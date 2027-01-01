import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentType } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import BookingCard from '../components/booking/BookingCard';
import i18n from '../i18n';
import authReducer from '../store/slices/authSlice';
import bookingsReducer from '../store/slices/bookingsSlice';
import paymentsReducer from '../store/slices/paymentsSlice';
import { answerQuestion } from '../test/answerQuestion';
import { formatDayAndTime } from '../utils/dateCalc';
import AdminBookingDetails from './Admin/AdminBookingDetails';
import AdminBookings from './Admin/AdminBookings';
import AdminPayments from './Admin/AdminPayments';
import BookingDetails from './BookingDetails';
import MyBookings from './User/MyBookings';
import Payment from './User/Payment';
import PaymentsList from './User/PaymentsList';

type Fields = { status?: string; payment?: Record<string, unknown> | null; [key: string]: unknown };

const stay = ({ payment, ...fields }: Fields = {}) => {
	const booking = {
		id: 1,
		accommodationId: 1,
		accommodation: { id: 1, name: 'House', city: 'Kyiv', status: 'PERMITTED' },
		createdAt: new Date().toISOString(),
		checkInDate: '2099-06-01T00:00:00.000Z',
		checkOutDate: '2099-06-05T00:00:00.000Z',
		status: 'CONFIRMED',
		totalPrice: 599.97,
		...fields,
	};
	return {
		...booking,
		payment: payment ? { id: 7, bookingId: 1, amount: 599.97, ...payment } : null,
	};
};
const page = (content: unknown[]) => ({ content, page: 0, totalPages: 1, totalElements: 1 });

const serve = (booking: ReturnType<typeof stay>) => {
	const { payment, ...withoutPayment } = booking;
	const answers: Record<string, unknown> = {
		'/bookings/1': booking,
		'/bookings': page([booking]),
		'/bookings/my': page([booking]),
		'/payments': page(payment ? [{ ...payment, booking: withoutPayment }] : []),
	};
	vi.spyOn(api, 'get').mockImplementation(async (url) => ({ data: answers[url] }));
};

const open = (Page: ComponentType, role = 'CUSTOMER') => {
	const store = configureStore({
		reducer: { auth: authReducer, bookings: bookingsReducer, payments: paymentsReducer },
		preloadedState: {
			auth: {
				...authReducer(undefined, { type: 'init' }),
				session: 'signedIn' as const,
				user: { id: 1, cleanRole: role },
			} as unknown as ReturnType<typeof authReducer>,
		},
	});
	return render(
		<Provider store={store}>
			<MemoryRouter initialEntries={['/1']}>
				<Routes>
					<Route path={Page === Payment ? '/:bookingId' : '/:id'} element={<Page />} />
				</Routes>
			</MemoryRouter>
		</Provider>,
	).container;
};

afterEach(async () => {
	cleanup();
	vi.restoreAllMocks();
	await i18n.changeLanguage('en');
});

const PAID = { status: 'PAID' };
const BANK_REFUSED = { status: 'PAID', refundFailedAt: '2099-01-01T00:00:00.000Z' };

const PLACES = {
	'own bookings': MyBookings,
	booking: BookingDetails,
	payment: Payment,
	'own payments': PaymentsList,
	'bookings of the manager': AdminBookings,
	'booking of the manager': AdminBookingDetails,
	'payments of the manager': AdminPayments,
} as const;
type Place = keyof typeof PLACES;

describe('a payment has one name everywhere', () => {
	it.each([
		['no payment', {}, 'Unpaid', 'Не оплачено'],
		['PENDING', { payment: { status: 'PENDING' } }, 'Awaiting payment', 'Очікує оплату'],
		['PAID', { payment: PAID }, 'Paid', 'Оплачено'],
		['FAILED', { payment: { status: 'FAILED' } }, 'Payment failed', 'Помилка оплати'],
		['CANCELED', { payment: { status: 'CANCELED' } }, 'Cancelled', 'Скасовано'],
		[
			'not back yet',
			{ status: 'CANCELED', payment: PAID },
			'Waiting for refund',
			'Очікує повернення',
		],
		[
			'refused by the bank',
			{ status: 'CANCELED', payment: BANK_REFUSED },
			'Refund failed',
			'Повернення не вдалося',
		],
		['REFUNDED', { status: 'CANCELED', payment: { status: 'REFUNDED' } }, 'Refunded', 'Повернено'],
	])('%s', async (_, fields: Fields, en, uk) => {
		for (const place of Object.keys(PLACES) as Place[]) {
			// These pages have nothing to show then
			if (!fields.payment && ['payment', 'own payments', 'payments of the manager'].includes(place))
				continue;
			if (fields.status === 'CANCELED' && place === 'own bookings') continue;

			serve(stay(fields));
			const opened = open(PLACES[place]);
			const badges = () => [...opened.querySelectorAll('.badge')].map((b) => b.textContent);
			await waitFor(() => expect(badges(), place).toContain(en));
			await act(() => i18n.changeLanguage('uk'));
			expect(badges(), place).toContain(uk);
			await i18n.changeLanguage('en');
			cleanup();
		}
	});

	it('the card names a waiting refund too, although the list hides canceled bookings', () => {
		open(() => <BookingCard booking={stay({ status: 'CANCELED', payment: PAID }) as never} />);
		expect(screen.getByText('Waiting for refund')).toBeVisible();
	});

	it('the manager can filter by each of them, also by the refunded ones', async () => {
		serve(stay({ payment: PAID }));
		open(AdminPayments, 'MANAGER');
		const options = within(await screen.findByRole('combobox')).getAllByRole('option');
		expect(options.map(({ textContent }) => textContent)).toEqual([
			'All',
			'Awaiting payment',
			'Paid',
			'Refunded',
			'Payment failed',
			'Cancelled',
		]);
		fireEvent.change(screen.getByRole('combobox'), { target: { value: 'REFUNDED' } });
		await waitFor(() =>
			expect(api.get).toHaveBeenLastCalledWith('/payments', {
				params: { page: 0, size: 5, status: 'REFUNDED' },
				signal: expect.any(AbortSignal),
			}),
		);
	});
});

const MANAGER_PLACES = ['bookings of the manager', 'booking of the manager'] as const;

const OLD = { createdAt: '2020-01-01T00:00:00.000Z' };
const OVER = { checkInDate: '2020-06-01T00:00:00.000Z', checkOutDate: '2020-06-05T00:00:00.000Z' };

it.each([
	['waiting', { status: 'PENDING', payment: { status: 'PENDING' } }, true],
	['failed', { status: 'PENDING', payment: { status: 'FAILED' } }, true],
	['confirmed, unpaid', { payment: { status: 'CANCELED' } }, true],
	['paid', { payment: PAID }, false],
	['the time is over', { status: 'PENDING', payment: { status: 'PENDING' }, ...OLD }, false],
	['the stay is over', { payment: { status: 'FAILED' }, ...OVER }, false],
	['canceled', { status: 'CANCELED', payment: { status: 'CANCELED' } }, false],
	['refunded', { status: 'CANCELED', payment: { status: 'REFUNDED' } }, false],
])('"Pay" is the same on four pages: %s', async (_, fields: Fields, canPay) => {
	for (const place of ['own bookings', 'booking', 'payment', 'own payments'] as const) {
		if (fields.status === 'CANCELED' && place === 'own bookings') continue;
		serve(stay(fields));
		const opened = open(PLACES[place]);
		await waitFor(() => expect(opened, place).toHaveTextContent('House'));
		expect(screen.queryAllByText(/^\s*Pay( Now)?$/), place).toHaveLength(canPay ? 1 : 0);
		if (canPay) expect(opened, place).not.toHaveTextContent('can no longer be paid');
		cleanup();
	}
});

describe('until when an unpaid booking is held', () => {
	const inMinutes = (count: number) => new Date(Date.now() + count * 60_000);
	const HELD_PLACES = ['own bookings', 'booking', 'payment'] as const;
	const seeHouse = async (place: Place, fields: Fields) => {
		serve(stay(fields));
		const opened = open(PLACES[place]);
		await waitFor(() => expect(opened, place).toHaveTextContent('House'));
	};
	const PAGE = { status: 'PENDING', sessionUrl: 'https://checkout.stripe.com/1' };

	it.each(HELD_PLACES)('%s: names the time in both languages', async (place) => {
		const createdAt = inMinutes(-10);
		await seeHouse(place, { status: 'PENDING', createdAt: createdAt.toISOString() });
		const end = new Date(createdAt.getTime() + 30 * 60_000);
		expect(
			screen.getByText(
				`We hold your booking until ${formatDayAndTime(end)}. If it is not paid by then, the dates become free again.`,
			),
		).toBeVisible();
		await act(() => i18n.changeLanguage('uk'));
		expect(
			screen.getByText(new RegExp(`Тримаємо ваше бронювання до ${formatDayAndTime(end)}`)),
		).toBeVisible();
	});

	it.each(HELD_PLACES)('%s: an open Stripe page gives more time', async (place) => {
		const expiresAt = inMinutes(33);
		const payment = { ...PAGE, expiresAt: expiresAt.toISOString() };
		await seeHouse(place, { status: 'PENDING', payment });
		expect(
			screen.getByText(new RegExp(`We hold your booking until ${formatDayAndTime(expiresAt)}`)),
		).toBeVisible();
	});

	it.each([
		['paid', { status: 'PENDING', payment: PAID }],
		['canceled', { status: 'CANCELED' }],
		['confirmed, unpaid', {}],
		['practice', { status: 'PENDING', isPractice: true }],
		['the time is over', { status: 'PENDING', ...OLD }],
	])('says nothing: %s', async (_, fields: Fields) => {
		for (const place of HELD_PLACES) {
			if (fields.status === 'CANCELED' && place === 'own bookings') continue;
			await seeHouse(place, fields);
			expect(screen.queryByText(/We hold your booking/), place).not.toBeInTheDocument();
			cleanup();
		}
	});
});

it.each([
	['the stay is ahead', { payment: PAID }, 1],
	['the guest is already there', { payment: PAID, checkInDate: OVER.checkInDate }, 0],
	['completed', { status: 'COMPLETED', payment: PAID }, 0],
])('"Cancel" is the same on the card and on the page: %s', async (_, fields, count) => {
	for (const place of ['own bookings', 'booking'] as const) {
		serve(stay(fields));
		open(PLACES[place]);
		await screen.findByText('House');
		expect(screen.queryAllByRole('button', { name: 'Cancel' }), place).toHaveLength(count);
		cleanup();
	}
});

it('own payments lead to our payment page, never straight to Stripe', async () => {
	const payment = { status: 'PENDING', sessionUrl: 'https://checkout.stripe.com/1' };
	serve(stay({ status: 'PENDING', payment }));
	open(PaymentsList);
	expect(await screen.findByRole('link', { name: 'Pay' })).toHaveAttribute('href', '/payment/1');
});

it('own payments lead to the booking when there is nothing to pay', async () => {
	serve(stay({ status: 'CANCELED', payment: PAID }));
	const opened = open(PaymentsList);
	const link = await screen.findByRole('link', { name: 'Details' });
	expect(link).toHaveAttribute('href', '/my-bookings/1');
	// The card has the tone of the badge, not of a paid stay
	expect(opened.querySelector('.payment-card')).toHaveClass('pending');
});

it.each([
	['the time to pay is over', { status: 'PENDING', ...OLD }, /can no longer be paid/],
	['the booking is canceled', { status: 'CANCELED' }, /is canceled and cannot be paid/],
])('the payment page says why there is no button: %s', async (_, fields, text) => {
	serve(stay(fields));
	open(Payment);
	expect(await screen.findByText(text)).toBeVisible();
	expect(screen.queryByRole('button')).not.toBeInTheDocument();
	expect(screen.getByRole('link')).toHaveAttribute('href', '/my-bookings');
	expect(screen.getByRole('link')).toHaveTextContent('Back to my bookings');
	expect(screen.queryByText(/verify the details|already been paid/)).not.toBeInTheDocument();
});

it('the payment page of a paid stay says only that it is paid', async () => {
	serve(stay({ payment: PAID }));
	open(Payment);
	expect(await screen.findByText(/has already been paid/)).toBeVisible();
	expect(screen.queryByRole('link', { name: 'Back to my bookings' })).not.toBeInTheDocument();
	expect(screen.queryByText(/cannot be paid|can no longer be paid/)).not.toBeInTheDocument();
});

/** As in a network: later than the page has removed the old notice. */
const refuseLater = () =>
	new Promise((_, reject) => {
		setTimeout(() => reject({ response: { data: { message: 'Refused' } } }), 10);
	});

describe('a cancel', () => {
	const SUM = /599\.97\sUAH will be returned/;

	it.each([
		['own bookings', { payment: PAID }, SUM],
		['own bookings', {}, /will be free for other guests/],
		['booking', { payment: PAID }, SUM],
		['booking', {}, /will be free for other guests/],
	] as const)('is asked about first: %s, %j', async (place, fields, question) => {
		const put = vi.spyOn(api, 'put');
		serve(stay(fields));
		open(PLACES[place]);
		fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
		const text = await answerQuestion('no');
		expect(text).toMatch(question);
		expect(text).toMatch(/House, 01\sJun\s2099\s– 05\sJun\s2099\n/);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(put).not.toHaveBeenCalled();
	});

	it.each([
		['the money is back', { status: 'REFUNDED' }, 'Booking successfully cancelled!'],
		['the money is not back yet', PAID, 'The refund is not finished yet'],
	])('own bookings after "yes": %s', async (_, payment, text) => {
		const answer = stay({ status: 'CANCELED', payment });
		const put = vi.spyOn(api, 'put').mockResolvedValue({ data: answer });
		serve(stay({ payment: PAID }));
		open(MyBookings);
		fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
		await answerQuestion('yes');
		expect(await screen.findByRole('alert')).toHaveTextContent(text);
		expect(put).toHaveBeenCalledExactlyOnceWith('/bookings/1', { status: 'CANCELED' });
		expect(screen.queryByText('House')).not.toBeInTheDocument();
	});

	/** In the list a manager chooses a status, on the page of a booking there is a button for it. */
	const choose = async (
		place: (typeof MANAGER_PLACES)[number],
		status: 'CANCELED' | 'COMPLETED',
	) => {
		if (place === 'bookings of the manager') {
			const select = await screen.findByRole('combobox', { name: 'Status: №1' });
			fireEvent.change(select, { target: { value: status } });
			return;
		}
		const name = status === 'CANCELED' ? 'Cancel the booking' : 'Mark as completed';
		fireEvent.click(await screen.findByRole('button', { name }));
	};

	describe.each(MANAGER_PLACES)('%s', (place) => {
		it.each([
			['paid', { payment: PAID }, SUM],
			['unpaid', {}, /will be free for other guests/],
			['waiting', { status: 'PENDING' }, /will be free for other guests/],
		])('a manager is asked before every cancel: %s', async (_, fields, question) => {
			const canceled = stay({ ...fields, status: 'CANCELED' });
			const put = vi.spyOn(api, 'put').mockResolvedValue({ data: canceled });
			serve(stay(fields));
			const opened = open(PLACES[place], 'MANAGER');

			await choose(place, 'CANCELED');
			expect(put).not.toHaveBeenCalled();
			expect(await answerQuestion('no')).toMatch(question);
			expect(put).not.toHaveBeenCalled();
			expect(opened.querySelectorAll('td .badge, .badge-group .badge, td select')).toHaveLength(2);
			expect(within(opened).queryByText('Cancelled', { selector: '.badge' })).toBeNull();

			await choose(place, 'CANCELED');
			await answerQuestion('yes');
			expect(put).toHaveBeenCalledExactlyOnceWith('/bookings/1', { status: 'CANCELED' });
			expect(await within(opened).findByText('Cancelled', { selector: '.badge' })).toBeVisible();
		});

		it('another status needs no question', async () => {
			const answer = stay({ payment: PAID, status: 'COMPLETED' });
			const put = vi.spyOn(api, 'put').mockResolvedValue({ data: answer });
			serve(stay({ payment: PAID }));
			const opened = open(PLACES[place], 'MANAGER');
			await choose(place, 'COMPLETED');
			expect(await within(opened).findByText('Completed', { selector: '.badge' })).toBeVisible();
			expect(put).toHaveBeenCalledExactlyOnceWith('/bookings/1', { status: 'COMPLETED' });
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		});

		it('the page takes the whole answer', async () => {
			const answer = stay({ status: 'CANCELED', payment: { status: 'REFUNDED' } });
			vi.spyOn(api, 'put').mockResolvedValue({ data: answer });
			serve(stay({ payment: PAID }));
			open(PLACES[place], 'MANAGER');
			await choose(place, 'CANCELED');
			await answerQuestion('yes');
			expect(await screen.findByText('Refunded', { selector: '.badge' })).toBeVisible();
		});
	});

	it.each(['own bookings', 'booking', ...MANAGER_PLACES] as const)(
		'%s: every refusal is scrolled into view, also the same one again',
		async (place) => {
			const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
			vi.spyOn(api, 'put').mockImplementation(refuseLater);
			serve(stay());
			open(PLACES[place], 'MANAGER');
			await screen.findByText('House');
			for (const times of [1, 2]) {
				if (place === 'own bookings' || place === 'booking')
					fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
				else await choose(place, 'CANCELED');
				await answerQuestion('yes');
				await waitFor(() => expect(scroll).toHaveBeenCalledTimes(times));
				// The box slides in from the side, so the page goes to the place above it
				const above = scroll.mock.contexts.at(-1) as Element;
				expect(above.nextElementSibling).toBe(screen.getByRole('alert'));
			}
		},
	);

	it.each([
		['booking', 'Delete'],
		['booking of the manager', 'Delete'],
	] as const)('%s: a refused delete is scrolled into view each time', async (place, name) => {
		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
		vi.spyOn(api, 'delete').mockImplementation(refuseLater);
		serve(stay({ status: 'CANCELED' }));
		open(PLACES[place], 'MANAGER');
		for (const times of [1, 2]) {
			fireEvent.click(await screen.findByRole('button', { name }));
			await answerQuestion('yes');
			await waitFor(() => expect(scroll).toHaveBeenCalledTimes(times));
		}
	});
});

it.each(['own bookings', 'booking', ...MANAGER_PLACES] as const)(
	'%s: a confirmed stay that is over is completed',
	async (place) => {
		serve(stay({ ...OVER, payment: PAID }));
		const opened = open(PLACES[place], 'MANAGER');
		expect(await within(opened).findByText('Completed', { selector: '.badge' })).toBeVisible();
		expect(within(opened).queryByText('Confirmed', { selector: '.badge' })).toBeNull();
	},
);

describe('the page of a booking', () => {
	const click = async (name: string) =>
		fireEvent.click(await screen.findByRole('button', { name }));

	it('shows the refund right after the cancel', async () => {
		serve(stay({ payment: PAID }));
		const answer = stay({ status: 'CANCELED', payment: { status: 'REFUNDED' } });
		vi.spyOn(api, 'put').mockResolvedValue({ data: answer });
		open(BookingDetails);
		await click('Cancel');
		await answerQuestion('yes');
		expect(await screen.findByText('Refunded')).toBeVisible();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('shows a refusal above the booking, and the booking stays', async () => {
		serve(stay({ payment: PAID }));
		const message = 'A booking can be changed or canceled only until the day before check-in';
		vi.spyOn(api, 'put').mockRejectedValue({ response: { data: { message } } });
		open(BookingDetails);
		await click('Cancel');
		await answerQuestion('yes');
		expect(await screen.findByRole('alert')).toHaveTextContent(message);
		expect(screen.getByText('House')).toBeVisible();
		await click('Close');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible();
	});

	it('repeats a refund that did not go through, without a question', async () => {
		serve(stay({ status: 'CANCELED', payment: PAID }));
		const put = vi
			.spyOn(api, 'put')
			.mockResolvedValueOnce({ data: stay({ status: 'CANCELED', payment: PAID }) })
			.mockResolvedValueOnce({
				data: stay({ status: 'CANCELED', payment: { status: 'REFUNDED' } }),
			});
		open(BookingDetails);
		await click('Repeat the refund');
		expect(await screen.findByRole('alert')).toHaveTextContent('The refund is not finished yet');

		await click('Repeat the refund');
		expect(await screen.findByText('Refunded')).toBeVisible();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(put.mock.calls).toEqual(Array(2).fill(['/bookings/1', { status: 'CANCELED' }]));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it.each([BookingDetails, AdminBookingDetails])(
		'tells honestly that the bank refused the refund, without a button',
		async (Page) => {
			serve(stay({ status: 'CANCELED', payment: BANK_REFUSED }));
			open(Page);
			expect(await screen.findByText(/has to be returned another way/)).toBeVisible();
			expect(screen.queryByRole('button')).not.toBeInTheDocument();
		},
	);
});
