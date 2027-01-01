import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_MESSAGES } from '../../../backend-nest/src/demo/demo.constants';
import api from '../api/axios';
import * as isMobile from '../hooks/useIsMobile';
import i18n from '../i18n';
import accommodationsReducer from '../store/slices/accommodationsSlice';
import authReducer from '../store/slices/authSlice';
import bookingsReducer from '../store/slices/bookingsSlice';
import paymentsReducer from '../store/slices/paymentsSlice';
import userReducer from '../store/slices/userSlice';
import { answerQuestion } from '../test/answerQuestion';
import MyAccommodations from './Accommodations/MyAccommodations';
import AdminAccommodations from './Admin/AdminAccommodations';
import AdminBookingDetails from './Admin/AdminBookingDetails';
import AdminBookings from './Admin/AdminBookings';
import AdminUsers from './Admin/AdminUsers';
import BookingDetails from './BookingDetails';
import MyBookings from './User/MyBookings';
import Profile from './User/Profile';

const PEOPLE = {
	demoManager: { id: 1, cleanRole: 'MANAGER', isDemo: true },
	manager: { id: 2, cleanRole: 'MANAGER', isDemo: false },
	demoGuest: { id: 3, cleanRole: 'CUSTOMER', isDemo: true },
	customer: { id: 4, cleanRole: 'CUSTOMER', isDemo: false },
};
type Person = keyof typeof PEOPLE;

const listing = (id: number, name: string, demoKind: string | null) => ({
	id,
	name,
	demoKind,
	type: 'HOUSE',
	city: 'Kyiv',
	dailyRate: 100,
	status: 'REQUIRES_VERIFICATION',
});
const LISTINGS = [
	listing(1, 'Seeded house', 'SEED'),
	listing(2, 'Practice house', 'PRACTICE'),
	listing(3, 'Visitor house', null),
];
const booking = (id: number, name: string, isPractice: boolean) => ({
	id,
	isPractice,
	userId: 4,
	accommodationId: id,
	accommodation: listing(id, name, null),
	checkInDate: '2099-06-01T00:00:00.000Z',
	checkOutDate: '2099-06-05T00:00:00.000Z',
	status: 'PENDING',
});
const BOOKINGS = [booking(1, 'Practice stay', true), booking(2, 'Visitor stay', false)];
const USERS = Object.entries(PEOPLE).map(([firstName, { id, cleanRole, isDemo }]) => ({
	id,
	firstName,
	lastName: 'Test',
	email: `${firstName}@test.com`,
	role: cleanRole,
	isDemo,
}));
const page = <T,>(content: T[]) => ({ content, page: 0, totalPages: 1, totalElements: 9 });

const answers: Record<string, unknown> = {
	'/accommodations': page(LISTINGS),
	'/accommodations/me': LISTINGS,
	'/bookings': page(BOOKINGS),
	'/bookings/my': page(BOOKINGS),
	'/bookings/1': BOOKINGS[0],
	'/bookings/2': BOOKINGS[1],
	'/users': USERS,
	'/users/me': USERS[0],
};

const open = (who: Person, element: ReactElement, id = 1) => {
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
				user: PEOPLE[who],
			},
		},
	});
	return render(
		<Provider store={store}>
			<MemoryRouter initialEntries={[`/page/${id}`]}>
				<Routes>
					<Route path="/page/:id" element={element} />
					<Route path="*" element={null} />
				</Routes>
			</MemoryRouter>
		</Provider>,
	);
};

/** The table row, or the card on a phone, with this text. */
const rowOf = async (text: string) =>
	(await screen.findByText(text)).closest<HTMLElement>(
		'tr, .admin-accommodation-card, .admin-booking-card, .admin-user-card, .booking-card',
	) as HTMLElement;

const controlsIn = (row: HTMLElement) => ({
	status: within(row).queryByRole('combobox') !== null,
	remove: row.querySelector('.btn-danger') !== null,
	edit: row.querySelector('a[href*="/edit/"]') !== null,
});

beforeEach(() => {
	vi.restoreAllMocks();
	vi.spyOn(isMobile, 'useIsMobile').mockReturnValue(false);
	vi.spyOn(api, 'get').mockImplementation(async (url) => ({
		data: answers[url.split('?')[0] as string] ?? page([]),
	}));
});

describe.each([
	['1440 px', false],
	['375 px', true],
])('the manager pages, %s', (_, mobile) => {
	beforeEach(() => {
		vi.spyOn(isMobile, 'useIsMobile').mockReturnValue(mobile);
	});

	it.each([
		['demoManager', 'Seeded house', { status: false, remove: false, edit: false }],
		['demoManager', 'Practice house', { status: true, remove: false, edit: false }],
		['demoManager', 'Visitor house', { status: false, remove: false, edit: false }],
		['manager', 'Seeded house', { status: false, remove: false, edit: false }],
		['manager', 'Practice house', { status: true, remove: false, edit: false }],
		['manager', 'Visitor house', { status: true, remove: true, edit: true }],
	] as const)('%s: %s', async (who, name, expected) => {
		open(who, <AdminAccommodations />);
		const row = await rowOf(name);
		expect(controlsIn(row)).toEqual(expected);
		// Without the control the status is still readable
		if (!expected.status) expect(within(row).getByText('Requires verification')).toBeVisible();
	});

	it.each([
		['demoManager', 'Practice stay', { status: true, remove: false }],
		['demoManager', 'Visitor stay', { status: false, remove: false }],
		['manager', 'Practice stay', { status: true, remove: true }],
		['manager', 'Visitor stay', { status: true, remove: true }],
	] as const)('%s: %s', async (who, name, expected) => {
		open(who, <AdminBookings />);
		expect(controlsIn(await rowOf(name))).toMatchObject(expected);
	});

	it.each([
		['demoManager', []],
		['manager', ['customer']],
	] as const)('%s can delete these users: %s', async (who, expected) => {
		open(who, <AdminUsers />);
		const deletable = [];
		for (const { firstName } of USERS) {
			const row = await rowOf(`${firstName}@test.com`);
			if (controlsIn(row).remove) deletable.push(firstName);
		}
		expect(deletable).toEqual(expected);
	});
});

it.each([false, true])(
	'a completed booking has its name and can be chosen, phone: %s',
	async (mobile) => {
		vi.spyOn(isMobile, 'useIsMobile').mockReturnValue(mobile);
		const content = BOOKINGS.map((item) => ({ ...item, status: 'COMPLETED' }));
		vi.spyOn(api, 'get').mockImplementation(async (url) => ({
			data: page(url.startsWith('/bookings') ? content : []),
		}));
		open('demoManager', <AdminBookings />);

		expect(within(await rowOf('Visitor stay')).getByText('Completed')).toBeVisible();
		const select = within(await rowOf('Practice stay')).getByRole<HTMLSelectElement>('combobox');
		expect(select).toHaveValue('COMPLETED');
		// Exactly the statuses that the API knows
		expect([...select.options].map(({ value }) => value).sort()).toEqual([
			'CANCELED',
			'COMPLETED',
			'CONFIRMED',
			'PENDING',
		]);
	},
);

it('the table of bookings paints a paid stay with the tone of its status', async () => {
	const content = [{ ...BOOKINGS[0], payment: { id: 5, status: 'PAID' } }];
	vi.spyOn(api, 'get').mockImplementation(async (url) => ({
		data: page(url.startsWith('/bookings') ? content : []),
	}));
	open('demoManager', <AdminBookings />);

	const badge = within(await rowOf('Practice stay')).getByText('Paid');
	expect(badge).toHaveClass('badge-status', 'badge-status-paid');
});

it.each([
	['the table', false, <AdminBookings key="page" />],
	['the cards', true, <AdminBookings key="page" />],
	['the page of one booking', false, <AdminBookingDetails key="page" />],
])('%s: a status that the API refuses cannot be chosen', async (_, mobile, element) => {
	vi.spyOn(isMobile, 'useIsMobile').mockReturnValue(mobile);
	vi.spyOn(api, 'get').mockImplementation(async (url) => ({
		data: url === '/bookings/1' ? BOOKINGS[0] : page([BOOKINGS[0]]),
	}));
	open('manager', element);

	const select = await screen.findByRole<HTMLSelectElement>('combobox');
	const closed = [...select.options].filter(({ disabled }) => disabled);
	expect(closed.map(({ value }) => value)).toEqual(['COMPLETED']);
});

it.each([
	['the table', false, <AdminBookings key="page" />],
	['the cards', true, <AdminBookings key="page" />],
	['the page of one booking', false, <AdminBookingDetails key="page" />],
])(
	'%s: a manager can delete a canceled booking only without a payment',
	async (_, mobile, element) => {
		vi.spyOn(isMobile, 'useIsMobile').mockReturnValue(mobile);
		const canSee = async (payment?: { status: string }) => {
			const canceled = { ...BOOKINGS[0], status: 'CANCELED', payment };
			vi.spyOn(api, 'get').mockImplementation(async (url) => ({
				data: url === '/bookings/1' ? canceled : page([canceled]),
			}));
			const { container, unmount } = open('manager', element);
			await screen.findByRole('combobox');
			const isShown = controlsIn(container).remove;
			unmount();
			return isShown;
		};

		expect(await canSee()).toBe(true);
		expect(await canSee({ status: 'CANCELED' })).toBe(false);
		expect(await canSee({ status: 'PAID' })).toBe(false);
	},
);

it.each([
	['own bookings', <MyBookings key="page" />],
	['one own booking', <BookingDetails key="page" />],
])('%s: a refused cancel shows the reason', async (_, element) => {
	const reason = 'A booking can be changed or canceled only until the day before check-in';
	vi.spyOn(api, 'put').mockRejectedValue({ response: { data: { message: reason } } });
	vi.spyOn(api, 'get').mockImplementation(async (url) => ({
		data: url === '/bookings/1' ? BOOKINGS[0] : page([BOOKINGS[0]]),
	}));
	open('customer', element);

	fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
	await answerQuestion('yes');
	expect(await screen.findByText(reason)).toBeVisible();
});

it('a practice listing can be approved or rejected, not sent back to wait', async () => {
	const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: { status: 'PERMITTED' } });
	open('demoManager', <AdminAccommodations />);
	const select = within(await rowOf('Practice house')).getByRole('combobox');

	const options = within(select).getAllByRole<HTMLOptionElement>('option');
	expect(options.filter(({ disabled }) => !disabled).map(({ value }) => value)).toEqual([
		'PERMITTED',
		'REJECTED',
	]);
	fireEvent.change(select, { target: { value: 'PERMITTED' } });
	await waitFor(() => expect(select).toHaveValue('PERMITTED'));
	expect(patch).toHaveBeenCalledWith('/accommodations/2/status', { status: 'PERMITTED' });
});

it.each([
	['demoManager', 1, { status: true, remove: false }],
	['demoManager', 2, { status: false, remove: false }],
	['manager', 2, { status: true, remove: true }],
] as const)('the page of one booking for %s, booking %i', async (who, id, expected) => {
	const { container } = open(who, <AdminBookingDetails />, id);
	await screen.findByText('Booking Details');
	expect(controlsIn(container)).toMatchObject(expected);
});

it.each([
	['demoManager', 0],
	['manager', 2],
	['demoGuest', 2],
	['customer', 2],
] as const)('own bookings: %s sees %i buttons to cancel', async (who, count) => {
	open(who, <MyBookings />);
	await screen.findByText('Practice stay');
	expect(screen.queryAllByText('Cancel')).toHaveLength(count);
});

it.each([
	['demoManager', 'PENDING', 0],
	['demoManager', 'CANCELED', 0],
	['customer', 'PENDING', 1],
	['customer', 'CANCELED', 1],
] as const)('one own booking: %s, %s', async (who, status, count) => {
	vi.spyOn(api, 'get').mockResolvedValue({ data: { ...BOOKINGS[1], status } });
	open(who, <BookingDetails />, 2);
	await screen.findByText('Booking Details');
	expect(screen.queryAllByText(/^(Cancel|Delete)\s*$/)).toHaveLength(count);
});

it.each([
	['demoManager', 0],
	['customer', 1],
] as const)('%s sees %i buttons to repeat a refund', async (who, count) => {
	const payment = { status: 'PAID', amount: 100 };
	vi.spyOn(api, 'get').mockResolvedValue({
		data: { ...BOOKINGS[1], status: 'CANCELED', payment },
	});
	open(who, <BookingDetails />, 2);
	await screen.findByText('Waiting for refund');
	expect(screen.queryAllByText('Repeat the refund')).toHaveLength(count);
});

it('own listings: a practice one has no buttons, an ordinary one has', async () => {
	open('demoGuest', <MyAccommodations />);
	expect(controlsIn(await rowOf('Practice house'))).toMatchObject({ edit: false, remove: false });
	expect(controlsIn(await rowOf('Visitor house'))).toMatchObject({ edit: true, remove: true });
});

it.each([
	['demoManager', false],
	['demoGuest', false],
	['customer', true],
] as const)('the profile of %s can be saved: %s', async (who, canSave) => {
	const { container } = open(who, <Profile />);
	await screen.findByDisplayValue('demoManager');
	expect(container.querySelector('[type=submit]') !== null).toBe(canSave);
	expect(container.querySelectorAll('input[readonly]')).toHaveLength(canSave ? 0 : 2);
});

it.each(['en', 'uk'])('every refusal of the API has a text: %s', (language) => {
	for (const message of Object.values(DEMO_MESSAGES)) {
		expect(i18n.exists(`apiErrors.${message}`, { lng: language, fallbackLng: [] })).toBe(true);
	}
});

const STAY = /01\sJun\s2099 – 05\sJun\s2099/;
it.each([
	['one own booking', 'customer', <BookingDetails key="page" />, 'Practice stay', STAY],
	[
		'own listings',
		'customer',
		<MyAccommodations key="page" />,
		'Visitor house',
		/past and canceled/,
	],
	['bookings', 'manager', <AdminBookings key="page" />, 'Practice stay', STAY],
	['one booking', 'manager', <AdminBookingDetails key="page" />, 'Practice stay', STAY],
	['listings', 'manager', <AdminAccommodations key="page" />, 'Visitor house', /past and canceled/],
	['people', 'manager', <AdminUsers key="page" />, 'customer@test.com', /past bookings of other/],
] as const)(
	'%s: a delete names what is lost, and «no» deletes nothing',
	async (_, who, element, text, lost) => {
		const canceled = { ...BOOKINGS[0], status: 'CANCELED' };
		vi.spyOn(api, 'get').mockImplementation(async (url) => ({
			data:
				url === '/bookings/1' ? canceled : url === '/bookings' ? page([canceled]) : answers[url],
		}));
		const remove = vi.spyOn(api, 'delete').mockResolvedValue({});
		const { container } = open(who, element);
		const row = (await screen.findAllByText(text))[0].closest('tr') ?? container;
		const press = () => fireEvent.click(within(row).getByRole('button', { name: /^Delete/ }));

		press();
		const question = await answerQuestion('no');
		expect(question).toContain(text);
		expect(question).toMatch(lost);
		expect(remove).not.toHaveBeenCalled();

		press();
		await answerQuestion('yes');
		expect(remove).toHaveBeenCalledTimes(1);
	},
);
