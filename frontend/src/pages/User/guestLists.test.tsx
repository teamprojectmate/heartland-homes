import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, Link, RouterProvider, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import i18n from '../../i18n';
import authReducer from '../../store/slices/authSlice';
import { answerQuestion } from '../../test/answerQuestion';
import BookingDetails from '../BookingDetails';
import MyBookings from './MyBookings';
import PaymentsList from './PaymentsList';

const SIZE = 5;
type Row = { id: number; status: string; [key: string]: unknown };
let bookings: Row[];
let payments: Row[];

const booking = (id: number, status = 'CONFIRMED', fields = {}): Row => ({
	id,
	status,
	createdAt: new Date().toISOString(),
	checkInDate: '2099-06-01T00:00:00.000Z',
	checkOutDate: '2099-06-05T00:00:00.000Z',
	totalPrice: 1000 + id,
	accommodation: { id: 50 + id, name: `House ${id}`, city: 'Kyiv', status: 'PERMITTED' },
	payment: null,
	...fields,
});

type Params = { page: number; size: number };
/** Answers like the API: only the rows of the page, and how many pages there are. */
const answer = (url: string, params?: Params) => {
	const one = url.match(/^\/bookings\/(\d+)$/)?.[1];
	if (one) return { data: bookings.find(({ id }) => id === Number(one)) };
	const rows = url === '/payments' ? payments : bookings;
	const { page, size } = params as Params;
	return {
		data: {
			content: rows.slice(page * size, (page + 1) * size),
			page,
			totalPages: Math.ceil(rows.length / size),
		},
	};
};

beforeEach(async () => {
	vi.restoreAllMocks();
	bookings = Array.from({ length: 12 }, (_, i) => booking(i + 1));
	payments = bookings.map((row) => ({
		id: row.id,
		bookingId: row.id,
		status: 'PAID',
		amount: 1000 + row.id,
		booking: row,
	}));
	vi.spyOn(api, 'get').mockImplementation(async (url, config) =>
		answer(url, config?.params as Params),
	);
	await i18n.changeLanguage('en');
});

const Address = () => {
	const { pathname, search } = useLocation();
	return <output>{pathname + search}</output>;
};
const withAddress = (element: React.ReactElement) => (
	<>
		<Address />
		<Link to="/my-bookings">to the list</Link>
		{element}
	</>
);
const open = (address: string, role = 'CUSTOMER', hasUser = true) => {
	const router = createMemoryRouter(
		[
			{ path: '/my-bookings', element: withAddress(<MyBookings />) },
			{ path: '/my-bookings/:id', element: withAddress(<BookingDetails />) },
			{ path: '/my-payments', element: withAddress(<PaymentsList />) },
		],
		{ initialEntries: [address] },
	);
	const store = configureStore({
		reducer: { auth: authReducer },
		preloadedState: {
			auth: {
				...authReducer(undefined, { type: 'init' }),
				session: 'signedIn' as const,
				user: hasUser ? { id: 4, cleanRole: role } : null,
			} as unknown as ReturnType<typeof authReducer>,
		},
	});
	render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return router;
};
const address = () => screen.getByText(/^\//, { selector: 'output' }).textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const seen = (id: number) => screen.findByRole('heading', { level: 2, name: `House ${id}` });
const cardOf = async (id: number) => (await seen(id)).closest('li') as HTMLLIElement;

describe.each(['/my-bookings', '/my-payments'])('%s', (list) => {
	it('keeps the page in the address, and «Back» returns to it', async () => {
		const router = open(list);
		await seen(1);
		press('Next');
		expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
		await seen(6);
		expect(address()).toBe(`${list}?page=2`);
		await act(() => router.navigate(-1));
		await seen(1);
		expect(address()).toBe(list);
	});

	it('a page past the end opens the last one', async () => {
		open(`${list}?page=9`);
		await seen(11);
		expect(address()).toBe(`${list}?page=3`);
	});

	it('the details lead back to the same page of the list', async () => {
		open(`${list}?page=2`);
		fireEvent.click(within(await cardOf(7)).getByRole('link', { name: 'Details' }));
		expect(await screen.findByRole('heading', { level: 1, name: 'House 7' })).toBeVisible();
		fireEvent.click(screen.getByRole('link', { name: /Back to list/ }));
		await seen(7);
		expect(address()).toBe(`${list}?page=2`);
	});

	it('«Try again» gives the keyboard to the heading', async () => {
		vi.mocked(api.get).mockRejectedValueOnce({ response: { status: 500 } });
		open(list);
		const button = await screen.findByRole('button', { name: 'Try again' });
		button.focus();
		fireEvent.click(button);
		await seen(1);
		expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
	});

	it('a late answer of another page changes nothing', async () => {
		let finish = (_: unknown) => {};
		vi.mocked(api.get).mockReturnValueOnce(
			new Promise((resolve) => {
				finish = resolve;
			}),
		);
		const router = open(list);
		await act(() => router.navigate(`${list}?page=3`));
		await seen(11);
		await act(async () =>
			finish(answer(list === '/my-payments' ? '/payments' : '', { page: 0, size: SIZE })),
		);
		expect(screen.getByRole('heading', { level: 2, name: 'House 11' })).toBeVisible();
		expect(screen.queryByText('House 1')).not.toBeInTheDocument();
	});

	it('one heading, and it stays while the list loads', () => {
		vi.mocked(api.get).mockReturnValue(new Promise(() => {}));
		open(list);
		expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
		expect(screen.queryByText(/^No .* yet$/)).not.toBeInTheDocument();
	});
});

it('each list asks for five rows of this guest', async () => {
	open('/my-bookings?page=2');
	await seen(6);
	open('/my-payments', 'MANAGER');
	await seen(1);
	expect(vi.mocked(api.get).mock.calls.map(([url, config]) => [url, config?.params])).toEqual([
		['/bookings/my', { page: 1, size: 5 }],
		// A manager without the number would get the payments of everybody
		['/payments', { userId: 4, page: 0, size: 5 }],
	]);
});

it('a manager whose number is not known yet sees no payments, not those of everybody', async () => {
	open('/my-payments', 'MANAGER', false);
	expect(await screen.findByText('No payments yet')).toBeVisible();
	expect(api.get).not.toHaveBeenCalled();
});

it('after a booking on page 2 the list opens on page 1', async () => {
	open('/my-bookings?page=2');
	await seen(6);
	bookings = [booking(99), ...bookings];
	fireEvent.click(screen.getByRole('link', { name: 'to the list' }));
	await seen(99);
	expect(address()).toBe('/my-bookings');
});

describe('canceled bookings', () => {
	it('five of them on the first page are shown, and older ones are reached', async () => {
		bookings = bookings.map((row, i) => (i < 5 ? { ...row, status: 'CANCELED' } : row));
		open('/my-bookings');
		await seen(1);
		expect(screen.getAllByText('Cancelled', { selector: '.badge' })).toHaveLength(5);
		expect(screen.queryByText('No bookings yet')).not.toBeInTheDocument();
		press('Next');
		await seen(6);
		expect(screen.getAllByText('Confirmed', { selector: '.badge' })).toHaveLength(5);
	});

	it.each([
		['no payment', null, 1],
		['a closed Stripe page, or Stripe has not answered', { status: 'CANCELED' }, 1],
		['a failed payment', { status: 'FAILED' }, 1],
		['the money waits', { status: 'PAID' }, 0],
		['the money is back', { status: 'REFUNDED' }, 0],
	])(
		'say that we have no payment, and do not deny that money was taken: %s',
		async (_, payment, count) => {
			bookings = [booking(1, 'CANCELED', { payment })];
			for (const place of ['/my-bookings', '/my-bookings/1']) {
				open(place);
				await screen.findAllByText('House 1');
				expect(
					screen.queryAllByText(
						/we have not received a payment\. If money was taken, it goes back/,
					),
					place,
				).toHaveLength(count);
				document.body.innerHTML = '';
			}
		},
	);
});

it('a card has the stay, the guests and the time to pay', async () => {
	bookings = [booking(1, 'PENDING', { guests: 2 }), booking(2)];
	open('/my-bookings');
	const card = await cardOf(1);
	expect(card).toHaveTextContent(/Kyiv01\sJun\s2099\s– 05\sJun\s2099 · Guests: 2/);
	expect(within(card).getByText(/^Pay by .* or the dates become free again\.$/)).toBeVisible();
	expect(within(card).getByRole('link', { name: 'Pay' })).toHaveAccessibleDescription('House 1');
	expect(await cardOf(2)).not.toHaveTextContent(/Guests|Pay by/);
});

describe('one booking', () => {
	it.each([
		['PERMITTED', 1],
		['REJECTED', 0],
		['REQUIRES_VERIFICATION', 0],
	])('leads to its listing only when guests can open it: %s', async (status, count) => {
		bookings = [booking(1, 'COMPLETED', { accommodation: { id: 51, name: 'House 1', status } })];
		open('/my-bookings/1');
		await screen.findByRole('heading', { level: 1, name: 'House 1' });
		const links = screen.queryAllByRole('link', { name: 'Listing page' });
		expect(links.map((link) => link.getAttribute('href'))).toEqual(
			Array(count).fill('/accommodations/51'),
		);
	});

	it.each([
		['paid', { status: 'PAID', amount: 5 }, 1],
		['unpaid', null, 0],
	])('promises the money back only when it was paid: %s', async (_, payment, count) => {
		bookings = [booking(1, 'CONFIRMED', { payment })];
		open('/my-bookings/1');
		await screen.findByRole('button', { name: 'Cancel the booking' });
		expect(screen.queryAllByText(/goes back to the card/)).toHaveLength(count);
	});

	it('next to «Repeat the refund» it says why, and that money cannot go back twice', async () => {
		bookings = [booking(1, 'CANCELED', { payment: { status: 'PAID', amount: 5 } })];
		open('/my-bookings/1');
		expect(await screen.findByText(/cannot be returned twice/)).toBeVisible();
	});

	const PAID = { payment: { status: 'PAID', amount: 5 } };
	it.each([
		['Repeat the refund', booking(1, 'CANCELED', PAID)],
		['Cancel the booking', booking(1, 'CONFIRMED', PAID)],
		['Delete', booking(1, 'CANCELED')],
	])(
		'a second press waits for the first answer, and the keyboard is kept: %s',
		async (name, row) => {
			bookings = [row];
			let finish = (_: unknown) => {};
			const answerLater = () =>
				new Promise((resolve) => {
					finish = resolve;
				});
			const put = vi.spyOn(api, 'put').mockImplementation(answerLater);
			const remove = vi.spyOn(api, 'delete').mockImplementation(answerLater);
			open('/my-bookings/1');
			const button = await screen.findByRole('button', { name });
			button.focus();
			fireEvent.click(button);
			if (name !== 'Repeat the refund') await answerQuestion('yes');
			await waitFor(() => expect(button).toBeDisabled());
			fireEvent.click(button);
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
			expect(put.mock.calls.length + remove.mock.calls.length).toBe(1);
			if (name === 'Delete') return;
			await act(async () =>
				finish({ data: booking(1, 'CANCELED', { payment: { status: 'REFUNDED', amount: 5 } }) }),
			);
			await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
		},
	);

	it('«Try again» reads it once more', async () => {
		vi.mocked(api.get).mockRejectedValueOnce({ response: { status: 500 } });
		open('/my-bookings/1');
		fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
		expect(await screen.findByRole('heading', { level: 1, name: 'House 1' })).toBeVisible();
	});

	it('a deleted one leads to the page of the list it was opened from', async () => {
		bookings[6] = booking(7, 'CANCELED');
		const remove = vi.spyOn(api, 'delete').mockResolvedValue({});
		const router = open('/my-bookings?page=2');
		fireEvent.click(within(await cardOf(7)).getByRole('link', { name: 'Details' }));
		fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
		await answerQuestion('yes');
		await seen(6);
		expect(remove).toHaveBeenCalledExactlyOnceWith('/bookings/7');
		expect(address()).toBe('/my-bookings?page=2');
		// «Back» must not open a booking that is gone
		await act(() => router.navigate(-1));
		expect(address()).toBe('/my-bookings?page=2');
	});

	it('the heading is not the name of the booking before', async () => {
		const router = open('/my-bookings/1');
		await screen.findByRole('heading', { level: 1, name: 'House 1' });
		vi.mocked(api.get).mockReturnValue(new Promise(() => {}));
		await act(() => router.navigate('/my-bookings/2'));
		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Booking Details');
	});
});
