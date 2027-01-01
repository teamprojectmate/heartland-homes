import '../i18n';
import { act, render, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import { setUser } from '../store/slices/authSlice';
import { store } from '../store/store';
import AppRoutes from './AppRoutes';

const get = vi.spyOn(api, 'get');

type Access = 'everyone' | 'signed in' | 'customer or manager' | 'manager';

// Address, file of the page, browser tab title, who may open it
const PAGES: [url: string, page: string, title: string, access: Access][] = [
	['/', 'Home', 'Home', 'everyone'],
	['/accommodations', 'Accommodations/Accommodations', 'All Accommodations', 'everyone'],
	['/accommodations/1', 'Accommodations/AccommodationDetails', 'Accommodation Details', 'everyone'],
	['/faq', 'Info/FAQ', 'FAQ', 'everyone'],
	['/support', 'Info/Support', 'Contact Us', 'everyone'],
	['/about', 'Info/About', 'About Us', 'everyone'],
	['/offers', 'Info/OffersPage', 'Offers & Discounts', 'everyone'],
	['/popular', 'Info/Popular', 'Popular Destinations', 'everyone'],
	['/partners', 'Info/Partners', 'Partners', 'everyone'],
	['/terms', 'Info/Terms', 'Terms of Use', 'everyone'],
	['/privacy', 'Info/Privacy', 'Privacy Policy', 'everyone'],
	['/cookies', 'Info/Cookies', 'Cookies', 'everyone'],

	['/my-bookings', 'User/MyBookings', 'My Bookings', 'signed in'],
	['/my-bookings/1', 'BookingDetails', 'Booking Details', 'signed in'],
	['/profile', 'User/Profile', 'My Profile', 'signed in'],
	['/payment/1', 'User/Payment', 'Payment', 'signed in'],
	['/payments/success', 'User/PaymentSuccess', 'Payment Result', 'signed in'],
	['/payment-success', 'User/PaymentSuccess', 'Payment Result', 'signed in'],
	['/payments/cancel', 'User/PaymentCancel', 'Payment', 'signed in'],
	['/payment-cancel', 'User/PaymentCancel', 'Payment', 'signed in'],
	['/my-payments', 'User/PaymentsList', 'My Payments', 'signed in'],

	[
		'/accommodations/new',
		'Accommodations/CreateAccommodation',
		'Create Accommodation',
		'customer or manager',
	],
	[
		'/my-accommodations',
		'Accommodations/MyAccommodations',
		'My Accommodations',
		'customer or manager',
	],
	[
		'/my-accommodations/edit/1',
		'Accommodations/EditMyAccommodation',
		'Edit My Accommodation',
		'customer or manager',
	],

	['/admin', 'Admin/AdminReview', 'Waiting for review', 'manager'],
	['/admin/review', 'Admin/AdminReview', 'Waiting for review', 'manager'],
	['/admin/review/1', 'Admin/AdminListing', 'Accommodation Details', 'manager'],
	['/admin/accommodations', 'Admin/AdminAccommodations', 'Accommodations', 'manager'],
	['/admin/accommodations/1', 'Admin/AdminListing', 'Accommodation Details', 'manager'],
	['/admin/accommodations/edit/1', 'Admin/AdminEditAccommodation', 'Edit Accommodation', 'manager'],
	['/admin/bookings', 'Admin/AdminBookings', 'Bookings', 'manager'],
	['/admin/bookings/1', 'Admin/AdminBookingDetails', 'Booking Details', 'manager'],
	['/admin/users', 'Admin/AdminUsers', 'Users', 'manager'],
	['/admin/payments', 'Admin/AdminPayments', 'Payments', 'manager'],
];

// OTHER is a role the site does not know: it tells "signed in" from "customer or manager"
const ROLES_WITH_ACCESS: Record<Access, string[]> = {
	everyone: ['GUEST', 'CUSTOMER', 'MANAGER', 'OTHER'],
	'signed in': ['CUSTOMER', 'MANAGER', 'OTHER'],
	'customer or manager': ['CUSTOMER', 'MANAGER'],
	manager: ['MANAGER'],
};

const signInAs = (role: string) =>
	act(() => {
		store.dispatch(setUser(role === 'GUEST' ? null : { id: 1, cleanRole: role }));
	});

const openPage = (url: string) =>
	render(
		<Provider store={store}>
			<MemoryRouter initialEntries={[url]}>
				<Suspense fallback={null}>
					<AppRoutes />
				</Suspense>
			</MemoryRouter>
		</Provider>,
	);

describe('AppRoutes', () => {
	beforeEach(() => {
		localStorage.clear();
		signInAs('GUEST');
		document.title = '';
		get.mockClear();
	});

	it.each([
		['/login', ['Sign In', 'Try as guest', 'Try as manager']],
		['/register', ['Sign Up']],
	])('%s offers no sign-in with another service', (url, buttons) => {
		const { container } = openPage(url);

		expect(container.querySelector('input[type="password"]')).toBeInTheDocument();
		expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(buttons);
		expect(container).not.toHaveTextContent(/google/i);
	});

	// A token from the address would sign the visitor into someone else's account
	it.each(['/login/success', '/auth/success'])('%s ignores a token in the address', async (url) => {
		openPage(`${url}?token=stolen`);

		expect(await screen.findByText('404')).toBeInTheDocument();
		expect(localStorage.getItem('session')).toBeNull();
		expect(get).not.toHaveBeenCalled();
	});

	it('an unknown address shows the 404 page', async () => {
		openPage('/no-such-page');

		expect(await screen.findByText('404')).toBeInTheDocument();
		expect(document.title).toBe('Page Not Found | Heartland Homes');
	});

	it('an unknown address of a manager shows it too, under the tabs', async () => {
		signInAs('MANAGER');
		openPage('/admin/no-such-page');

		expect(await screen.findByText('404')).toBeInTheDocument();
		expect(screen.getByRole('navigation', { name: 'Admin Panel' })).toBeInTheDocument();
		await waitFor(() => expect(document.title).toBe('Page Not Found | Heartland Homes'));
	});

	it.each([
		['/login', 'Sign In'],
		['/register', 'Sign Up'],
	])('%s has the tab title "%s"', (url, title) => {
		openPage(url);

		expect(document.title).toBe(`${title} | Heartland Homes`);
	});

	describe.each(['GUEST', 'CUSTOMER', 'MANAGER', 'OTHER'])('for %s', (role) => {
		beforeAll(() => {
			// The page itself is replaced by its file name: only the routing is under test
			for (const [, page] of PAGES) {
				vi.doMock(`../pages/${page}`, () => ({ default: () => <p>{`page ${page}`}</p> }));
			}
		});

		it.each(PAGES)('%s: %s', async (url, page, title, access) => {
			signInAs(role);
			openPage(url);

			if (ROLES_WITH_ACCESS[access].includes(role)) {
				expect(await screen.findByText(`page ${page}`)).toBeInTheDocument();
				// The title is set just after the page appears
				await waitFor(() => expect(document.title).toBe(`${title} | Heartland Homes`));
				return;
			}

			const refusal = role === 'GUEST' ? 'Sign In' : 'Access denied';
			expect(await screen.findByText(refusal, { selector: 'h1, h2' })).toBeInTheDocument();
			expect(screen.queryByText(`page ${page}`)).not.toBeInTheDocument();
		});
	});
});
