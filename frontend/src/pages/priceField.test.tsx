import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import api from '../api/axios';
import '../i18n';
import { store } from '../store/store';
import CreateAccommodation from './Accommodations/CreateAccommodation';
import EditMyAccommodation from './Accommodations/EditMyAccommodation';
import AdminEditAccommodation from './Admin/AdminEditAccommodation';

// The map needs a real browser
vi.mock('../components/BaseMap', () => ({ default: () => null }));
vi.mock('../components/MapPicker', () => ({ default: () => null }));

beforeEach(() => {
	vi.spyOn(api, 'get').mockResolvedValue({ data: { id: 1, name: 'Saved', amenities: [] } });
	store.dispatch({ type: 'auth/setUser', payload: { id: 1 } });
});

afterEach(() => {
	vi.restoreAllMocks();
});

it.each<[string, ReactElement]>([
	['a new listing', <CreateAccommodation key="page" />],
	['own listing', <EditMyAccommodation key="page" />],
	['the manager', <AdminEditAccommodation key="page" />],
])('the browser lets a price with kopiykas through: %s', async (_, page) => {
	render(
		<Provider store={store}>
			<MemoryRouter initialEntries={['/1']}>
				<Routes>
					<Route path="/:id" element={page} />
				</Routes>
			</MemoryRouter>
		</Provider>,
	);
	const price = await screen.findByLabelText<HTMLInputElement>('Price per night');

	fireEvent.change(price, { target: { value: '199.99' } });

	expect(price).toHaveValue(199.99);
	expect(price).toBeValid();
});
