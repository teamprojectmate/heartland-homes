import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import i18n from '../../i18n';
import authReducer from '../../store/slices/authSlice';
import { answerQuestion } from '../../test/answerQuestion';
import AdminAccommodations from './AdminAccommodations';
import AdminBookingDetails from './AdminBookingDetails';
import AdminBookings from './AdminBookings';
import AdminEditAccommodation from './AdminEditAccommodation';
import AdminPayments from './AdminPayments';
import AdminUsers from './AdminUsers';

const SIZE = 10;
type Row = { id: number; status: string; [field: string]: unknown };
let rows: Row[];

const bookings = (length: number, status = 'PENDING'): Row[] =>
	Array.from({ length }, (_, index) => ({
		id: index + 1,
		status,
		userId: 5,
		accommodation: { id: 1, name: `Stay ${index + 1}` },
		checkInDate: '2099-06-01T00:00:00.000Z',
		checkOutDate: '2099-06-05T00:00:00.000Z',
		totalPrice: 100,
	}));
const listings = (length: number, status = 'PERMITTED'): Row[] =>
	Array.from({ length }, (_, index) => ({
		id: index + 1,
		status,
		name: `Listing ${index + 1}`,
		type: 'HOUSE',
		city: 'Kyiv',
		location: 'Khreshchatyk 1',
		latitude: 50.4,
		longitude: 30.5,
		size: '2',
		amenities: ['WiFi'],
		image: 'https://example.com/1.jpg',
		dailyRate: 100,
	}));

type Params = { page: number; size: number; status?: string };
const LISTS = ['/bookings', '/accommodations/search', '/users', '/payments'];
/** Answers like the API: a filter, pages, one record. */
const answer = (url: string, params?: Params) => {
	if (!params || !LISTS.includes(url))
		return { data: rows.find(({ id }) => url.endsWith(`/${id}`)) };
	const { page, size, status } = params;
	const found = rows.filter((row) => !status || row.status === status);
	const content = found.slice(page * size, (page + 1) * size);
	return { data: { content, page, totalPages: Math.ceil(found.length / size) } };
};

beforeEach(() => {
	// jsdom has no layout
	Element.prototype.scrollIntoView = vi.fn();
	vi.spyOn(api, 'get').mockImplementation(async (url, config) =>
		answer(url, config?.params as Params),
	);
	vi.spyOn(api, 'delete').mockImplementation(async (url) => {
		rows = rows.filter(({ id }) => !url.endsWith(`/${id}`));
		return {};
	});
	const save = async (url: string, change: unknown) => {
		rows = rows.map((row) =>
			url.split('/').includes(String(row.id)) ? { ...row, ...(change as object) } : row,
		);
		return { data: rows.find(({ id }) => url.split('/').includes(String(id))) };
	};
	vi.spyOn(api, 'put').mockImplementation(save);
	vi.spyOn(api, 'patch').mockImplementation(save);
});
afterEach(async () => {
	vi.restoreAllMocks();
	await i18n.changeLanguage('en');
});

const Address = () => {
	const { pathname, search } = useLocation();
	return <output>{pathname + search}</output>;
};
const withAddress = (element: React.ReactElement) => (
	<>
		<Address />
		{element}
	</>
);
const open = (address: string) => {
	const router = createMemoryRouter(
		[
			{ path: '/admin/bookings', element: withAddress(<AdminBookings />) },
			{ path: '/admin/bookings/:id', element: withAddress(<AdminBookingDetails />) },
			{ path: '/admin/accommodations', element: withAddress(<AdminAccommodations />) },
			{
				path: '/admin/accommodations/edit/:id',
				element: withAddress(<AdminEditAccommodation />),
			},
			{ path: '/admin/payments', element: withAddress(<AdminPayments />) },
			{ path: '/admin/users', element: withAddress(<AdminUsers />) },
			{ path: '/away', element: withAddress(<p>Away</p>) },
		],
		{ initialEntries: ['/away', address] },
	);
	const store = configureStore({
		reducer: { auth: authReducer },
		preloadedState: {
			auth: {
				...authReducer(undefined, { type: 'init' }),
				session: 'signedIn' as const,
				user: { id: 99, cleanRole: 'MANAGER' },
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
const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
const filterBy = (value: string) =>
	fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value } });
const rowOf = async (text: string) =>
	(await screen.findByText(text)).closest('tr') as HTMLTableRowElement;
const askToDelete = async (text: string) =>
	fireEvent.click(within(await rowOf(text)).getByRole('button', { name: 'Delete' }));
const refusal = (message: string) => ({ response: { data: { message } } });

describe('bookings', () => {
	it('the oldest one is reached, and its page leads back to the same place', async () => {
		rows = [...bookings(3, 'CANCELED'), ...bookings(15).slice(3)];
		const router = open('/admin/bookings');
		await screen.findByText('Stay 10');
		expect(screen.queryByText('Stay 11')).not.toBeInTheDocument();

		filterBy('PENDING');
		await screen.findByText('Stay 13');
		await press('Next');
		const last = await rowOf('Stay 15');
		expect(address()).toBe('/admin/bookings?status=PENDING&page=2');

		const details = within(last).getByRole('link', { name: 'Details' });
		fireEvent.click(details);
		await screen.findByRole('heading', { name: 'Booking Details' });
		await act(() => router.navigate(-1));
		await screen.findByText('Stay 15');
		expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('PENDING');

		fireEvent.click(within(await rowOf('Stay 15')).getByRole('link', { name: 'Details' }));
		fireEvent.click(await screen.findByRole('link', { name: /Back to list/ }));
		await screen.findByText('Stay 15');
		expect(address()).toBe('/admin/bookings?status=PENDING&page=2');
	});

	it('a deleted one on its own page leads back to its list, and «Back» does not open it', async () => {
		rows = bookings(12);
		const router = open('/admin/bookings?page=2');
		fireEvent.click(within(await rowOf('Stay 12')).getByRole('link', { name: 'Details' }));
		await press('Delete');
		await answerQuestion('yes');
		await screen.findByText('Stay 11');
		expect(address()).toBe('/admin/bookings?page=2');
		await act(() => router.navigate(-1));
		await screen.findByText('Stay 11');
		expect(address()).toBe('/admin/bookings?page=2');
	});

	it('one that no longer fits the filter leaves the list, and nobody is skipped', async () => {
		rows = bookings(11);
		open('/admin/bookings?status=PENDING');
		const select = within(await rowOf('Stay 1')).getByRole('combobox');
		fireEvent.change(select, { target: { value: 'CONFIRMED' } });
		expect(await screen.findByText('Stay 11')).toBeVisible();
		expect(screen.queryByText('Stay 1')).not.toBeInTheDocument();
	});

	it('a confirmed stay that is over is completed for people, and a manager can still end it', async () => {
		const over = { checkInDate: '2020-06-01', checkOutDate: '2020-06-05' };
		rows = [{ ...bookings(1, 'CONFIRMED')[0], ...over, payment: { status: 'PAID', amount: 100 } }];
		open('/admin/bookings');
		const row = within(await rowOf('Stay 1'));
		expect(row.getByText('Completed')).toBeVisible();
		expect(row.queryByRole('combobox')).not.toBeInTheDocument();

		fireEvent.click(row.getByRole('link', { name: 'Details' }));
		expect(await screen.findByText('Completed', { selector: '.badge' })).toBeVisible();
		expect(screen.getByRole('button', { name: 'Cancel the booking' })).toBeVisible();
		await press('Mark as completed');
		await waitFor(() =>
			expect(api.put).toHaveBeenCalledExactlyOnceWith('/bookings/1', { status: 'COMPLETED' }),
		);
		await waitFor(() =>
			expect(screen.queryByRole('button', { name: 'Mark as completed' })).not.toBeInTheDocument(),
		);
	});

	it('a button of one booking cannot be pressed twice', async () => {
		rows = bookings(1);
		vi.mocked(api.put).mockReturnValue(new Promise(() => {}));
		open('/admin/bookings/1');
		await press('Confirm the booking');
		for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
	});
});

it.each([
	['saved', 'Cancelled'],
	['refused', 'Awaiting confirmation'],
])(
	'the page of a booking, %s: the keyboard stays, the notice does not follow to another',
	async (kind, badge) => {
		rows = bookings(2);
		const router = open('/admin/bookings/1');
		if (kind === 'refused') vi.mocked(api.put).mockRejectedValue(refusal('Refused'));
		const button = await screen.findByRole('button', { name: 'Cancel the booking' });
		button.focus();
		fireEvent.click(button);
		await answerQuestion('yes');
		if (kind === 'refused') await screen.findByText('Refused');
		expect(await screen.findByText(badge, { selector: '.badge' })).toBeVisible();
		await waitFor(() => expect(document.body).not.toHaveFocus());

		await act(() => router.navigate('/admin/bookings/2'));
		await screen.findByText('Stay 2');
		expect(screen.queryByText('Refused')).not.toBeInTheDocument();
	},
);

it('the answer about one booking changes nothing on the page of another', async () => {
	rows = bookings(2);
	const router = open('/admin/bookings/1');
	let finish = () => {};
	vi.mocked(api.put).mockReturnValue(
		new Promise((resolve) => {
			finish = () => resolve({ data: { ...rows[0], status: 'CONFIRMED' } });
		}),
	);
	await press('Confirm the booking');
	await act(() => router.navigate('/admin/bookings/2'));
	await screen.findByText('Stay 2');
	await act(async () => finish());
	expect(screen.getByText('Stay 2')).toBeVisible();
	expect(screen.queryByText('Stay 1')).not.toBeInTheDocument();
});

it('a row that looks like a card is still a row of a table for a screen reader', async () => {
	rows = bookings(1);
	open('/admin/bookings');
	await screen.findByText('Stay 1');
	// CSS takes the roles of the tags away, and jsdom does not know it: the written ones are counted
	for (const [tag, role] of [
		['table', 'table'],
		['tbody', 'rowgroup'],
		['tbody tr', 'row'],
		['td', 'cell'],
	])
		for (const element of document.querySelectorAll(tag))
			expect(element).toHaveAttribute('role', role);
});

describe('listings', () => {
	it('a list on its way does not bring back the status from before', async () => {
		rows = listings(2, 'REQUIRES_VERIFICATION');
		open('/admin/accommodations');
		await screen.findByText('Listing 2');
		const old = answer('/accommodations/search', { page: 0, size: SIZE });
		let finish = () => {};
		vi.mocked(api.get).mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = () => resolve(old);
				}),
		);
		await askToDelete('Listing 1');
		await answerQuestion('yes');
		const select = screen.getByRole('combobox', { name: 'Status: Listing 2' });
		fireEvent.change(select, { target: { value: 'PERMITTED' } });
		await waitFor(() => expect(select).toHaveValue('PERMITTED'));
		await act(async () => finish());
		expect(select).toHaveValue('PERMITTED');
		expect(screen.queryByText('Listing 1')).not.toBeInTheDocument();
	});

	it('a refused status is named, and the select keeps the old one', async () => {
		rows = listings(1);
		vi.mocked(api.patch).mockRejectedValue(refusal('Refused'));
		open('/admin/accommodations');
		const select = await screen.findByRole('combobox', { name: 'Status: Listing 1' });
		fireEvent.change(select, { target: { value: 'REJECTED' } });
		expect(await screen.findByRole('alert')).toHaveTextContent('Refused');
		expect(select).toHaveValue('PERMITTED');
	});

	it('are filtered by the API and return from the form to the same page', async () => {
		rows = [...listings(2, 'REJECTED'), ...listings(14).slice(2)];
		open('/admin/accommodations?status=PERMITTED&page=2');
		const row = within(await rowOf('Listing 14'));
		expect(api.get).toHaveBeenCalledExactlyOnceWith('/accommodations/search', {
			params: { page: 1, size: SIZE, status: 'PERMITTED' },
			signal: expect.any(AbortSignal),
		});

		fireEvent.click(row.getByRole('link', { name: 'Edit' }));
		await waitFor(() => expect(screen.getByLabelText('City')).toHaveValue('Kyiv'));
		await press('Save');
		await screen.findByText('Listing 14');
		expect(address()).toBe('/admin/accommodations?status=PERMITTED&page=2');
	});

	it('a saved status changes only the badge of its row', async () => {
		rows = listings(2, 'REQUIRES_VERIFICATION');
		open('/admin/accommodations');
		const select = await screen.findByRole('combobox', { name: 'Status: Listing 2' });
		select.focus();
		fireEvent.change(select, { target: { value: 'PERMITTED' } });
		await waitFor(() => expect(select).toHaveValue('PERMITTED'));
		expect(select).toHaveFocus();
		expect(screen.getByRole('combobox', { name: 'Status: Listing 1' })).toHaveValue(
			'REQUIRES_VERIFICATION',
		);
		expect(screen.getByText('Listing 2')).toBeVisible();
	});
});

/** The two lists from which something can be deleted. */
const WITH_DELETE = [
	['/admin/accommodations', () => listings(12), 'Listing'],
	[
		'/admin/users',
		() => bookings(12).map(({ id }) => ({ id, status: '', firstName: 'Ann', lastName: `${id}` })),
		'Ann',
	],
] as const;

describe.each(WITH_DELETE)('%s', (path, make, word) => {
	beforeEach(() => {
		rows = make();
	});

	it('the place of a deleted row is taken by one of the next page, the others stay', async () => {
		open(path);
		await askToDelete(`${word} 1`);
		let finish = () => {};
		vi.mocked(api.get).mockImplementationOnce(
			(url, config) =>
				new Promise((resolve) => {
					finish = () => resolve(answer(url, config?.params as Params));
				}),
		);
		await answerQuestion('yes');
		await waitFor(() => expect(screen.queryByText(`${word} 1`)).not.toBeInTheDocument());
		expect(screen.getByText(`${word} 2`)).toBeVisible();
		await act(async () => finish());
		expect(screen.getByText(`${word} 11`)).toBeVisible();
	});

	it('the keyboard goes to the heading when the pressed button is gone', async () => {
		open(path);
		await askToDelete(`${word} 1`);
		await answerQuestion('yes');
		await screen.findByText(`${word} 11`);
		expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
	});

	it('the last row of the last page: the page before it opens', async () => {
		rows = rows.slice(0, 11);
		open(`${path}?page=2`);
		await askToDelete(`${word} 11`);
		let finish = () => {};
		vi.mocked(api.get).mockImplementationOnce(
			(url, config) =>
				new Promise((resolve) => {
					finish = () => resolve(answer(url, config?.params as Params));
				}),
		);
		await answerQuestion('yes');
		await waitFor(() => expect(screen.queryByText(`${word} 11`)).not.toBeInTheDocument());
		expect(screen.queryByText(/^No /)).not.toBeInTheDocument();
		await act(async () => finish());
		await screen.findByText(`${word} 10`);
		expect(address()).toBe(path);
	});

	it('an open question stays one question when the list cannot be read again', async () => {
		const router = open(path);
		await screen.findByText(`${word} 1`);
		await press('Next');
		await askToDelete(`${word} 11`);
		const dialog = screen.getByRole('dialog');
		vi.mocked(api.get).mockRejectedValueOnce(refusal('Refused'));
		await act(() => router.navigate(-1));
		await screen.findByText('Refused');
		expect(screen.getByRole('dialog')).toBe(dialog);

		await answerQuestion('no');
		await press('Try again');
		await screen.findByText(`${word} 1`);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(api.delete).not.toHaveBeenCalled();
	});

	it('a row that is being deleted is busy, and a second delete is not sent', async () => {
		open(path);
		const row = await rowOf(`${word} 1`);
		let finish = () => {};
		vi.mocked(api.delete).mockReturnValue(
			new Promise((resolve) => {
				finish = () => resolve({});
			}),
		);
		for (const _ of [1, 2]) {
			await askToDelete(`${word} 1`);
			await answerQuestion('yes');
		}
		expect(api.delete).toHaveBeenCalledTimes(1);
		expect(row).toHaveAttribute('aria-busy', 'true');
		expect(await rowOf(`${word} 2`)).toHaveAttribute('aria-busy', 'false');

		// After a refusal it can be tried again
		vi.mocked(api.delete).mockRejectedValueOnce(refusal('Refused'));
		await act(async () => finish());
		await askToDelete(`${word} 2`);
		await answerQuestion('yes');
		await screen.findByText('Refused');
		await waitFor(async () =>
			expect(await rowOf(`${word} 2`)).toHaveAttribute('aria-busy', 'false'),
		);
	});

	it('a delete whose list cannot be read again keeps the other rows', async () => {
		open(path);
		await askToDelete(`${word} 1`);
		vi.mocked(api.get).mockRejectedValueOnce(refusal('No connection'));
		await answerQuestion('yes');
		await screen.findByText('No connection');
		expect(screen.getByText(`${word} 2`)).toBeVisible();
		expect(screen.queryByText(`${word} 1`)).not.toBeInTheDocument();

		await press('Try again');
		expect(await screen.findByText(`${word} 11`)).toBeVisible();
		expect(screen.queryByText('No connection')).not.toBeInTheDocument();
	});

	it('the request for a closed list is cancelled', async () => {
		const router = open(path);
		await screen.findByText(`${word} 1`);
		const signal = vi.mocked(api.get).mock.lastCall?.[1]?.signal;
		expect(signal?.aborted).toBe(false);
		await act(() => router.navigate('/away'));
		expect(signal?.aborted).toBe(true);
	});

	it('a refusal is shown over the list, and the row stays', async () => {
		vi.mocked(api.delete).mockRejectedValue(refusal('Refused'));
		open(path);
		await askToDelete(`${word} 1`);
		await answerQuestion('yes');
		expect(await screen.findByRole('alert')).toHaveTextContent('Refused');
		expect(screen.getByText(`${word} 1`)).toBeVisible();

		await press('Next');
		await screen.findByText(`${word} 11`);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('an answer after the page is closed asks for nothing', async () => {
		const router = open(path);
		let finish = () => {};
		vi.mocked(api.delete).mockReturnValue(
			new Promise((resolve) => {
				finish = () => resolve({});
			}),
		);
		await askToDelete(`${word} 1`);
		await answerQuestion('yes');
		await act(() => router.navigate('/away'));
		const count = vi.mocked(api.get).mock.calls.length;
		await act(async () => finish());
		expect(api.get).toHaveBeenCalledTimes(count);
	});

	it.each(['answer', 'refusal'])('a late %s about another page is dropped', async (kind) => {
		const router = open(path);
		await screen.findByText(`${word} 1`);
		let finish = () => {};
		vi.mocked(api.get).mockImplementationOnce(
			(url, config) =>
				new Promise((resolve, reject) => {
					finish = () =>
						kind === 'answer'
							? resolve(answer(url, config?.params as Params))
							: reject(refusal('Refused'));
				}),
		);
		await press('Next');
		await act(() => router.navigate(-1));
		await screen.findByText(`${word} 1`);
		await act(async () => finish());
		expect(screen.getByText(`${word} 1`)).toBeVisible();
		expect(screen.queryByText(`${word} 11`)).not.toBeInTheDocument();
		expect(screen.queryByText('Refused')).not.toBeInTheDocument();
	});
});

it.each([
	['/admin/bookings', 'No bookings yet'],
	['/admin/accommodations', 'No accommodations yet.'],
	['/admin/payments', 'No payments yet'],
	['/admin/users', 'No data available'],
])(
	'%s: an error is never shown as an empty list, and «Try again» reads it',
	async (path, empty) => {
		rows = [];
		vi.mocked(api.get).mockRejectedValueOnce(refusal('Refused'));
		open(path);
		await screen.findByText('Refused');
		expect(screen.queryByText(empty)).not.toBeInTheDocument();
		await press('Try again');
		expect(await screen.findByText(empty)).toBeVisible();
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
	},
);

it('a role has its word in both languages, also an unknown one', async () => {
	const roles = ['CUSTOMER', 'ROLE_MANAGER', 'AUDITOR', undefined];
	rows = roles.map((role, index) => ({ id: index + 1, status: '', firstName: 'Ann', role }));
	open('/admin/users');
	await screen.findAllByText('Ann');
	const words = () => [...document.querySelectorAll('.badge')].map((b) => b.textContent?.trim());
	expect(words()).toEqual(['Customer', 'Manager', 'AUDITOR', 'Unknown']);
	await act(() => i18n.changeLanguage('uk'));
	expect(words()).toEqual(['Клієнт', 'Менеджер', 'AUDITOR', 'Невідомо']);
});

it('a payment leads to its booking and names the listing', async () => {
	const [booking] = bookings(1);
	rows = [
		{ id: 4, status: 'PAID', bookingId: 1, amount: 50, createdAt: '2026-12-08T10:00:00Z', booking },
	];
	open('/admin/payments?status=PAID');
	const row = within(await rowOf('Stay 1'));
	expect(row.getByText(/08\sDec\s2026/)).toBeVisible();
	fireEvent.click(row.getByRole('link', { name: '№1' }));
	vi.mocked(api.get).mockResolvedValue({ data: booking });
	fireEvent.click(await screen.findByRole('link', { name: /Back to list/ }));
	expect(address()).toBe('/admin/payments?status=PAID');
});
