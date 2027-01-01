import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import i18n from '../i18n';
import authReducer, { setUser } from '../store/slices/authSlice';
import type { User } from '../types';
import Header from './Header';

const GUEST = [
	['Home', '/'],
	['Sign In', '/login'],
	['Sign Up', '/register'],
];
const CUSTOMER = [
	['Home', '/'],
	['My Bookings', '/my-bookings'],
	['My Payments', '/my-payments'],
	['My Accommodations', '/my-accommodations'],
	['Profile', '/profile'],
];
const MANAGER = [...CUSTOMER.slice(0, 4), ['Admin Panel', '/admin'], ...CUSTOMER.slice(4)];

const show = (role?: string) => {
	const store = configureStore({ reducer: { auth: authReducer } });
	const { container } = render(
		<Provider store={store}>
			<MemoryRouter>
				<Header />
			</MemoryRouter>
		</Provider>,
	);
	// The profile arrives after the header is already on the page
	if (role) act(() => void store.dispatch(setUser({ id: 1, role } as User)));
	const burger = container.querySelector('.burger') as HTMLElement;
	const bar = screen.getByRole('navigation', { name: 'Main navigation' });
	const drawer = container.querySelector('.drawer') as HTMLElement;
	return { bar, drawer, burger };
};
const linksOf = (block: HTMLElement) =>
	within(block)
		.getAllByRole('link')
		.map((link) => [link.textContent?.trim(), link.getAttribute('href')]);

const resizeTo = (width: number) => {
	window.innerWidth = width;
	fireEvent(window, new Event('resize'));
};

beforeAll(async () => {
	await i18n.changeLanguage('en');
});
beforeEach(() => {
	localStorage.setItem('theme', 'light'); // without it the header asks matchMedia, which jsdom lacks
});

describe('header', () => {
	it.each([
		['a guest', undefined, GUEST],
		['a customer', 'CUSTOMER', CUSTOMER],
		['a manager', 'MANAGER', MANAGER],
	])('gives %s the same links in the bar and in the menu', (_, role, links) => {
		const { bar, drawer } = show(role);
		expect(linksOf(bar)).toEqual(links);
		expect(linksOf(drawer)).toEqual(links);
	});

	it.each([
		[undefined, false],
		['CUSTOMER', false],
		['MANAGER', true],
	])('role %s: the bar, the menu and its button change at the wider width: %s', (role, wider) => {
		for (const part of Object.values(show(role))) {
			expect(part.classList.contains('nav-long')).toBe(wider);
		}
	});

	it('lets a signed-in person sign out from the bar', async () => {
		vi.spyOn(api, 'post').mockResolvedValue({});
		const { bar } = show('CUSTOMER');
		fireEvent.click(within(bar).getByRole('button', { name: 'Sign Out' }));
		await waitFor(() => expect(linksOf(bar)).toEqual(GUEST));
	});

	it.each([
		['CUSTOMER', 1023, 1024],
		['MANAGER', 1279, 1280],
	])(
		'closes the open menu of a %s only when the bar has room for all links',
		(role, narrow, wide) => {
			const { burger } = show(role);
			fireEvent.click(burger);

			resizeTo(narrow);
			expect(burger).toHaveAttribute('aria-expanded', 'true');

			resizeTo(wide);
			expect(burger).toHaveAttribute('aria-expanded', 'false');
		},
	);
});

it.each([
	['/', 1],
	['/faq', 0],
])('the logo on %s scrolls the page up %i times', (address, times) => {
	const root = document.createElement('div');
	root.id = 'root';
	root.scrollTo = vi.fn();
	document.body.append(root);
	render(
		<Provider store={configureStore({ reducer: { auth: authReducer } })}>
			<MemoryRouter initialEntries={[address]}>
				<Header />
			</MemoryRouter>
		</Provider>,
	);
	fireEvent.click(screen.getByRole('link', { name: 'Heartland Homes' }));
	expect(root.scrollTo).toHaveBeenCalledTimes(times);
	root.remove();
});
