import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import api from '../api/axios';
import i18n from '../i18n';
import { store } from '../store/store';
import AccommodationDetails from './Accommodations/AccommodationDetails';
import EditMyAccommodation from './Accommodations/EditMyAccommodation';
import AdminEditAccommodation from './Admin/AdminEditAccommodation';

// The map needs a real browser
vi.mock('../components/BaseMap', () => ({ default: () => null }));
vi.mock('../components/MapPicker', () => ({ default: () => null }));
vi.mock('../components/booking', () => ({
	BookingBox: () => <input aria-label="dates" defaultValue="Saved" />,
}));

const LISTING = {
	id: 1,
	name: 'Saved',
	type: 'HOTEL',
	city: 'Kyiv',
	amenities: ['wifi'],
	dailyRate: 1,
};

beforeEach(() => {
	vi.spyOn(api, 'get').mockResolvedValue({ data: LISTING });
	store.dispatch({ type: 'auth/setUser', payload: { id: 1 } });
});

afterEach(async () => {
	vi.restoreAllMocks();
	await i18n.changeLanguage('en');
});

it.each<[string, ReactElement]>([
	['the owner form', <EditMyAccommodation key="page" />],
	['the manager form', <AdminEditAccommodation key="page" />],
	['the booking dates', <AccommodationDetails key="page" />],
])('a language switch keeps what the visitor typed: %s', async (_, page) => {
	const router = createMemoryRouter([{ path: '/:id', element: page }], { initialEntries: ['/1'] });
	render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	fireEvent.change(await screen.findByDisplayValue('Saved'), { target: { value: 'Typed' } });

	await act(async () => {
		await i18n.changeLanguage('uk');
	});

	expect(screen.getByDisplayValue('Typed')).toBeInTheDocument();
});
