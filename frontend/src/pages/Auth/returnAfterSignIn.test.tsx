import '../../i18n';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import Header from '../../components/Header';
import { setUser } from '../../store/slices/authSlice';
import { store } from '../../store/store';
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
vi.mock('../../components/booking', () => ({ BookingForm: () => <p>Booking form</p> }));

const LISTING = { id: 7, name: 'House', type: 'HOUSE', city: 'Kyiv', latitude: 50, longitude: 30 };

let role = 'CUSTOMER';
const get = vi.spyOn(api, 'get');
const post = vi.spyOn(api, 'post');

const open = (address: string) => {
	const router = createMemoryRouter(
		[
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
		],
		{ initialEntries: [address] },
	);
	const { container } = render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	const page = within(container);
	const addressNow = () => router.state.location.pathname + router.state.location.search;
	return { container, page, addressNow };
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

beforeEach(() => {
	role = 'CUSTOMER';
	sessionStorage.clear();
	localStorage.setItem('theme', 'light'); // without it the header asks matchMedia, which jsdom lacks
	store.dispatch(setUser(null));
	Element.prototype.scrollIntoView = vi.fn(); // jsdom does not scroll
	get.mockReset().mockImplementation(async (url) => {
		if (url.startsWith('/users')) return { data: { id: 1, role } };
		if (url === '/accommodations/7') return { data: LISTING };
		return { data: { content: [LISTING], totalPages: 1, totalElements: 1 } };
	});
	post.mockReset().mockResolvedValue({ data: { token: 'token', refreshToken: 'refresh' } });
});

describe('after sign-in', () => {
	it.each([
		['the button next to the price', '.btn'],
		['the header', '.nav-desktop *'],
		['the menu on a phone', '.drawer *'],
	])('the visitor returns to the same listing with its query: %s', async (_, link) => {
		const { container, addressNow } = open('/accommodations/7?from=mail');
		await screen.findByRole('heading', { name: 'House' });

		fireEvent.click(linkInPage('Sign In', link));
		await signIn(container);

		expect(await screen.findByText('Booking form')).toBeInTheDocument();
		expect(addressNow()).toBe('/accommodations/7?from=mail');
	});

	it.each([
		['the link in the form', '.form-subtitle *'],
		['the header', '.nav-desktop *'],
	])('registration on the way does not lose the listing: %s', async (_, link) => {
		const { container, addressNow } = open('/accommodations/7?from=mail');
		await screen.findByRole('heading', { name: 'House' });
		fireEvent.click(linkInPage('Sign In', '.btn'));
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

		expect(await screen.findByText('Booking form')).toBeInTheDocument();
		expect(addressNow()).toBe('/accommodations/7?from=mail');
	});

	it('the visitor of the window on the map gets the page of that listing', async () => {
		const { container, addressNow } = open('/accommodations?city=Kyiv');
		const map = await screen.findByRole('region', { name: 'map' });
		fireEvent.click(await within(map).findByRole('img'));
		const dialog = await waitFor(
			() => container.querySelector('.accommodation-modal-content') as HTMLElement,
		);

		fireEvent.click(await within(dialog).findByRole('link', { name: 'Sign In' }));
		await signIn(container);

		expect(await screen.findByText('Booking form')).toBeInTheDocument();
		expect(addressNow()).toBe('/accommodations/7');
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
