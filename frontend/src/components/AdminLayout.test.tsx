import '../i18n';
import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import api from '../api/axios';
import i18n from '../i18n';
import authReducer from '../store/slices/authSlice';
import AdminLayout from './AdminLayout';
import Header from './Header';

beforeEach(() => {
	vi.spyOn(api, 'get').mockResolvedValue({ data: { totalElements: 0 } });
	localStorage.setItem('theme', 'light'); // without it the header asks matchMedia, which jsdom lacks
});
afterEach(async () => {
	vi.restoreAllMocks();
	await i18n.changeLanguage('en');
});

const open = (address: string) => {
	const store = configureStore({
		reducer: { auth: authReducer },
		preloadedState: {
			auth: {
				...authReducer(undefined, { type: 'init' }),
				session: 'signedIn' as const,
				user: { id: 1, cleanRole: 'MANAGER' },
			} as unknown as ReturnType<typeof authReducer>,
		},
	});
	return render(
		<Provider store={store}>
			<MemoryRouter initialEntries={[address]}>
				<Header />
				<main>
					<Routes>
						<Route path="/admin" element={<AdminLayout />}>
							<Route path="*" element={<p>page</p>} />
						</Route>
					</Routes>
				</main>
			</MemoryRouter>
		</Provider>,
	).container;
};
const tabs = () => within(screen.getByRole('navigation', { name: 'Admin Panel' }));

it.each([
	['/admin/review', 'To review'],
	['/admin/review/1', 'To review'],
	['/admin/accommodations', 'Accommodations'],
	['/admin/accommodations/1', 'Accommodations'],
	['/admin/accommodations/edit/1', 'Accommodations'],
	['/admin/bookings', 'Bookings'],
	['/admin/bookings/1', 'Bookings'],
	['/admin/payments', 'Payments'],
	['/admin/users', 'Users'],
])('%s has the tab «%s»', (address, name) => {
	open(address);
	expect(tabs().getAllByRole('link')).toHaveLength(5);
	const current = tabs()
		.getAllByRole('link')
		.filter((link) => link.getAttribute('aria-current') === 'page');
	expect(current.map(({ textContent }) => textContent)).toEqual([name]);
});

it('the page has one main and one header, and the menu is the one of the site', () => {
	const page = open('/admin/bookings');
	expect(page.querySelectorAll('main')).toHaveLength(1);
	expect(page.querySelectorAll('header')).toHaveLength(1);
	const drawer = within(page.querySelector('.drawer') as HTMLElement);
	expect(drawer.getByText('My Bookings')).toBeInTheDocument();
	expect(drawer.getByText('Sign Out')).toBeInTheDocument();
});

it('the row of tabs moves to the open one, also when the number or the words change', async () => {
	const at = { offsetLeft: 300, offsetWidth: 100 };
	for (const [name, value] of Object.entries(at))
		vi.spyOn(HTMLElement.prototype, name as 'offsetLeft', 'get').mockImplementation(() => value);
	vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320);
	let answer = () => {};
	vi.mocked(api.get).mockReturnValueOnce(
		new Promise((resolve) => {
			answer = () => resolve({ data: { totalElements: 12 } });
		}),
	);
	open('/admin/payments');
	const row = screen.getByRole('navigation', { name: 'Admin Panel' }).firstElementChild as Element;
	expect(row.scrollLeft).toBe(190);

	row.scrollLeft = 0;
	await act(async () => answer());
	expect(screen.getByText('12')).toBeVisible();
	expect(row.scrollLeft).toBe(190);

	row.scrollLeft = 0;
	fireEvent.click(tabs().getByRole('link', { name: 'Users' }));
	expect(row.scrollLeft).toBe(190);

	row.scrollLeft = 0;
	await act(() => i18n.changeLanguage('uk'));
	expect(row.scrollLeft).toBe(190);
});
