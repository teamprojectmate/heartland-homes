import '../../i18n';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, format } from 'date-fns';
import { Provider } from 'react-redux';
import { createBrowserRouter, Outlet, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import Header from '../../components/Header';
import { setUser } from '../../store/slices/authSlice';
import { store } from '../../store/store';
import { toDateKey } from '../../utils/bookingDates';
import { formatDay } from '../../utils/dateCalc';
import AccommodationDetails from '../Accommodations/AccommodationDetails';
import Accommodations from '../Accommodations/Accommodations';
import Login from './Login';
import ProtectedRoute from './ProtectedRoute';
import Register from './Register';

// The map needs a real browser
vi.mock('../../components/BaseMap', () => ({
	default: ({
		items,
		renderPopup,
	}: {
		items: { id: number }[];
		renderPopup: (item: { id: number }) => React.ReactNode;
	}) => <section aria-label="map">{items.map((item) => renderPopup(item))}</section>,
}));

const LISTING = {
	id: 7,
	name: 'House',
	type: 'HOUSE',
	city: 'Kyiv',
	latitude: 50,
	longitude: 30,
	dailyRate: 100,
	maxGuests: 4,
};
const day = (daysAhead: number) => addDays(new Date(), daysAhead);
const DATES = `checkIn=${toDateKey(day(40))}&checkOut=${toDateKey(day(43))}`;

// jsdom does not scroll
const scrollIntoView = vi.fn();
Element.prototype.scrollIntoView = scrollIntoView;

let role = 'CUSTOMER';
const get = vi.spyOn(api, 'get');
const post = vi.spyOn(api, 'post');

const routers: { dispose: () => void }[] = [];
afterEach(() => {
	for (const router of routers.splice(0)) router.dispose();
});

const open = (address: string) => {
	window.history.replaceState(null, '', address);
	const router = createBrowserRouter([
		{
			element: (
				<>
					<Header />
					<Outlet />
				</>
			),
			children: [
				{ path: '/accommodations', element: <Accommodations /> },
				{ path: '/accommodations/:id', element: <AccommodationDetails /> },
				{ path: '/login', element: <Login /> },
				{ path: '/register', element: <Register /> },
				{
					path: '/admin/users',
					element: (
						<ProtectedRoute>
							<p>Users</p>
						</ProtectedRoute>
					),
				},
				{ path: '/', element: <p>Home</p> },
			],
		},
	]);
	const { container } = render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	const page = within(container);
	routers.push(router);
	const addressNow = () => router.state.location.pathname + router.state.location.search;
	return { container, page, addressNow, router };
};

const fill = (placeholder: string, value: string) =>
	fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
const submit = (container: HTMLElement) =>
	fireEvent.submit(container.querySelector('form') as HTMLFormElement);

const signIn = async (container: HTMLElement) => {
	await screen.findByPlaceholderText('Email');
	fill('Email', 'guest@example.com');
	fill('Password', 'password');
	submit(container);
};

const linkInPage = (name: string, className: string) => {
	const link = screen.getAllByRole('link', { name }).find((el) => el.matches(className));
	return link as HTMLElement;
};

const findBookButton = () => screen.findByRole('button', { name: 'Book Now' });

/** What the form holds: check-in, check-out, guests. */
const chosen = () =>
	['Check-in date', 'Check-out date', /^Guests/].map(
		(label) => screen.getByLabelText<HTMLInputElement>(label).value,
	);
const shown = (daysAhead: number) => format(day(daysAhead), 'dd MMM yyyy');
/** The same day in a text of the page: there September is "Sept", in a field it is "Sep". */
const inText = (daysAhead: number) => formatDay(toDateKey(day(daysAhead)));

const choose = async (form: HTMLElement) => {
	for (const [label, daysAhead] of [
		['Check-in date', 40],
		['Check-out date', 43],
	] as const) {
		const field = within(form).getByLabelText(label);
		fireEvent.change(field, { target: { value: shown(daysAhead) } });
		fireEvent.blur(field);
	}
	await userEvent.selectOptions(within(form).getByLabelText(/^Guests/), '3');
};

beforeEach(() => {
	role = 'CUSTOMER';
	localStorage.setItem('theme', 'light'); // without it the header asks matchMedia, which jsdom lacks
	store.dispatch(setUser(null));
	scrollIntoView.mockClear();
	get.mockReset().mockImplementation(async (url) => {
		if (url === '/accommodations/7') return { data: LISTING };
		if (url === '/accommodations/7/booked-dates') return { data: [] };
		return { data: { content: [LISTING], totalPages: 1, totalElements: 1 } };
	});
	post
		.mockReset()
		.mockImplementation(async () => ({ data: { token: 'token', user: { id: 1, role } } }));
});

describe('after sign-in', () => {
	it.each([
		['the link in the form', 'Sign in to book', '.btn'],
		['the header', 'Sign In', '.nav-desktop *'],
		['the menu on a phone', 'Sign In', '.drawer *'],
	])('the visitor returns to the same listing with its query: %s', async (_, name, link) => {
		const { container, addressNow } = open('/accommodations/7?from=mail');
		await screen.findByRole('heading', { name: 'House' });

		fireEvent.click(linkInPage(name, link));
		await signIn(container);

		expect(await findBookButton()).toBeInTheDocument();
		expect(addressNow()).toBe('/accommodations/7?from=mail');
	});

	it.each([
		['the link in the form', '.form-subtitle *'],
		['the header', '.nav-desktop *'],
	])('registration on the way does not lose the listing: %s', async (_, link) => {
		const { container, addressNow } = open('/accommodations/7?from=mail');
		await screen.findByRole('heading', { name: 'House' });
		fireEvent.click(linkInPage('Sign in to book', '.btn'));
		await screen.findByPlaceholderText('Password');

		fireEvent.click(linkInPage('Sign Up', link));
		await screen.findByPlaceholderText('First name');
		fill('First name', 'Test');
		fill('Last name', 'User');
		fill('Email', 'guest@example.com');
		fill('Password', 'password');
		fill('Confirm password', 'password');
		submit(container);
		// Both forms have the email field: wait until the first one is gone
		await waitFor(() =>
			expect(screen.queryByPlaceholderText('First name')).not.toBeInTheDocument(),
		);
		expect(addressNow()).toBe('/login');
		await signIn(container);

		expect(await findBookButton()).toBeInTheDocument();
		expect(addressNow()).toBe('/accommodations/7?from=mail');
	});

	it.each([
		['the form', 'Sign in to book', '.btn'],
		['the header', 'Sign In', '.nav-desktop *'],
	])('the chosen dates and guests are still there: a link in %s', async (_, name, link) => {
		const { container, addressNow } = open('/accommodations/7?from=mail');
		await screen.findByRole('heading', { name: 'House' });
		const steps = window.history.length;
		await choose(container);
		expect(window.history.length).toBe(steps);
		expect(screen.getByText(`Free cancellation until ${inText(39)}, inclusive.`)).toBeVisible();
		const address = `/accommodations/7?from=mail&checkIn=${toDateKey(day(40))}&guests=3&checkOut=${toDateKey(day(43))}`;
		expect(addressNow()).toBe(address);

		fireEvent.click(linkInPage(name, link));
		await signIn(container);

		await findBookButton();
		expect(addressNow()).toBe(address);
		expect(chosen()).toEqual([shown(40), shown(43), '3']);
		expect(post.mock.calls.map(([url]) => url)).toEqual(['/auth/login']); // nothing booked by itself
	});

	it('a check-in without a check-out is still there too', async () => {
		const { container, addressNow } = open('/accommodations/7');
		await screen.findByRole('heading', { name: 'House' });
		const field = screen.getByLabelText('Check-in date');
		fireEvent.change(field, { target: { value: shown(40) } });
		fireEvent.blur(field);
		fireEvent.click(linkInPage('Sign in to book', '.btn'));
		await signIn(container);

		await findBookButton();
		expect(chosen()).toEqual([shown(40), '', '1']);
		expect(addressNow()).toBe(`/accommodations/7?checkIn=${toDateKey(day(40))}&guests=1`);
	});

	it('the filled form is on the screen, once', async () => {
		const { container, router } = open(`/accommodations/7?${DATES}`);
		await screen.findByRole('heading', { name: 'House' });
		expect(scrollIntoView).not.toHaveBeenCalled();
		fireEvent.click(linkInPage('Sign In', '.nav-desktop *'));
		await signIn(container);

		await findBookButton();
		expect(scrollIntoView.mock.contexts).toEqual([
			container.querySelector('.booking-details-card'),
		]);
		// «Back» to this page must not move it again
		await waitFor(() => expect(router.state.location.state).toBeNull());
		expect(router.state.location.search).toBe(`?${DATES}`);
	});

	it('a form with nothing chosen does not move the page', async () => {
		const { container } = open('/accommodations/7');
		await screen.findByRole('heading', { name: 'House' });
		fireEvent.click(linkInPage('Sign In', '.nav-desktop *'));
		await signIn(container);
		await findBookButton();
		expect(scrollIntoView).not.toHaveBeenCalled();
	});

	it('dates chosen later stay in the address and do not move the page', async () => {
		const { container, addressNow } = open('/accommodations/7');
		await screen.findByRole('heading', { level: 1, name: 'House' });
		fireEvent.click(linkInPage('Sign in to book', '.btn'));
		await signIn(container);
		await findBookButton();

		await choose(container);
		await waitFor(() => expect(addressNow()).toContain('checkOut='));
		expect(addressNow()).toContain('checkIn=');
		expect(addressNow()).toContain('guests=3');
		expect(scrollIntoView).not.toHaveBeenCalled();
	});

	it('a late answer to a booking does not take away a visitor who is leaving', async () => {
		let answer = () => {};
		store.dispatch(setUser({ id: 1, cleanRole: 'CUSTOMER' }));
		post.mockImplementation(
			() =>
				new Promise((resolve) => {
					answer = () => resolve({ data: { id: 1 } });
				}),
		);
		const { addressNow } = open(`/accommodations/7?${DATES}&guests=2`);
		fireEvent.click(await findBookButton());
		await waitFor(() => expect(post).toHaveBeenCalledTimes(1));

		// The address has changed, the next page is still loading
		window.history.pushState(null, '', '/faq');
		await act(async () => answer());
		expect(window.location.pathname).toBe('/faq');
		expect(addressNow()).not.toContain('/my-bookings');
	});

	it('a late answer about taken dates does not pull back a visitor who is leaving', async () => {
		let answer = () => {};
		const taken = { checkInDate: toDateKey(day(40)), checkOutDate: toDateKey(day(41)) };
		get.mockImplementation(async (url) => {
			if (url === '/accommodations/7') return { data: LISTING };
			return new Promise((resolve) => {
				answer = () => resolve({ data: [taken] });
			});
		});
		open(`/accommodations/7?${DATES}&guests=2`);
		await screen.findByRole('heading', { name: 'House' });

		// The address has changed, the next page is still loading
		window.history.pushState(null, '', '/faq');
		await act(async () => answer());

		expect(screen.getByText(/already taken/)).toBeInTheDocument();
		expect(window.location.pathname).toBe('/faq');
	});

	it('dates that somebody has taken leave the address', async () => {
		const taken = { checkInDate: toDateKey(day(40)), checkOutDate: toDateKey(day(41)) };
		get.mockImplementation(async (url) => ({
			data: url === '/accommodations/7' ? LISTING : [taken],
		}));
		const { addressNow } = open(`/accommodations/7?${DATES}&guests=2`);

		await screen.findByText(
			`${inText(40)} – ${inText(43)}: already taken. Please choose other dates.`,
		);
		expect(addressNow()).toBe('/accommodations/7?guests=2');
	});

	it('the demo button keeps the dates and guests too', async () => {
		open(`/accommodations/7?${DATES}&guests=2`);
		fireEvent.click(await screen.findByRole('link', { name: 'Sign in to book' }));
		fireEvent.click(await screen.findByRole('button', { name: 'Try as guest' }));

		await findBookButton();
		expect(chosen()).toEqual([shown(40), shown(43), '2']);
	});

	describe('from the window on the map', () => {
		const openWindow = async (address: string) => {
			const opened = open(address);
			const map = await screen.findByRole('region', { name: 'map' });
			fireEvent.click(await within(map).findByRole('img'));
			const dialog = await waitFor(
				() => opened.container.querySelector('.accommodation-modal-content') as HTMLElement,
			);
			await within(dialog).findByRole('link', { name: 'Sign in to book' });
			return { ...opened, dialog };
		};
		const goOn = async (container: HTMLElement, dialog: HTMLElement) => {
			fireEvent.click(within(dialog).getByRole('link', { name: 'Sign in to book' }));
			await signIn(container);
			await findBookButton();
		};

		it('which closes with Escape, its button and a press beside it, not inside it', async () => {
			const { container, dialog } = await openWindow('/accommodations');
			const shownWindow = () => container.querySelector('dialog');
			expect(shownWindow()).toHaveAccessibleName('Accommodation Details');
			expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
			fireEvent.click(dialog);
			expect(shownWindow()).toBeInTheDocument();

			const openAgain = () =>
				fireEvent.click(within(screen.getByRole('region', { name: 'map' })).getByRole('button'));
			// The browser closes it by itself on Escape
			await act(async () => shownWindow()?.close());
			expect(shownWindow()).not.toBeInTheDocument();
			openAgain();
			// Closed before it is removed: only then the browser gives the focus back
			const close = vi.spyOn(shownWindow() as HTMLDialogElement, 'close');
			fireEvent.click(shownWindow() as HTMLElement);
			expect(shownWindow()).not.toBeInTheDocument();
			expect(close).toHaveBeenCalledTimes(1);
			openAgain();
			fireEvent.click(within(shownWindow() as HTMLElement).getByRole('button', { name: 'Close' }));
			expect(shownWindow()).not.toBeInTheDocument();
		});

		it('the visitor gets the page of that listing', async () => {
			const { container, dialog, addressNow } = await openWindow('/accommodations?city=Kyiv');
			await goOn(container, dialog);
			expect(addressNow()).toBe('/accommodations/7');
		});

		it('with the dates and guests of the search', async () => {
			const { container, dialog, addressNow } = await openWindow(
				`/accommodations?city=Kyiv&${DATES}&guests=2`,
			);
			await goOn(container, dialog);
			expect(addressNow()).toBe(`/accommodations/7?${DATES}&guests=2`);
		});

		it('with the ones chosen in the window, which leave the search as it was', async () => {
			const { container, dialog, addressNow } = await openWindow('/accommodations?city=Kyiv');
			await choose(dialog);
			expect(
				within(dialog).getByText(`Free cancellation until ${inText(39)}, inclusive.`),
			).toBeInTheDocument();
			expect(addressNow()).toBe('/accommodations?city=Kyiv');
			await goOn(container, dialog);
			expect(addressNow()).toBe(`/accommodations/7?${DATES}&guests=3`);
			expect(chosen()).toEqual([shown(40), shown(43), '3']);
		});
	});

	it.each([
		['CUSTOMER', '/'],
		['MANAGER', '/admin/users?page=2'],
	])('%s who asked for an admin page gets %s', async (signedInRole, expected) => {
		role = signedInRole;
		const { container, addressNow } = open('/admin/users?page=2');
		await signIn(container);

		await waitFor(() => expect(addressNow()).toBe(expected));
	});

	it('the visitor who came straight to sign-in gets the home page', async () => {
		const { container, addressNow } = open('/login');
		await signIn(container);

		await waitFor(() => expect(addressNow()).toBe('/'));
	});
});
