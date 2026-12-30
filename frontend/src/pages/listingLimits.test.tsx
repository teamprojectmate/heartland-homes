import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
vi.mock('../components/MapPicker', () => ({
	default: ({ onSelect }: { onSelect: (point: object) => void }) => (
		<>
			<button type="button" onClick={() => onSelect({ latitude: '95', longitude: '30' })}>
				Bad Latitude
			</button>
			<button type="button" onClick={() => onSelect({ latitude: '50', longitude: '640' })}>
				Bad Longitude
			</button>
			<button type="button" onClick={() => onSelect({ latitude: '50', longitude: '30' })}>
				Good point
			</button>
		</>
	),
}));

const SAVED = {
	id: 1,
	name: 'Saved',
	type: 'HOUSE',
	city: 'Kyiv',
	dailyRate: 100,
	amenities: ['wifi'],
	latitude: 0,
	longitude: 0,
};

beforeEach(() => {
	vi.spyOn(api, 'get').mockResolvedValue({ data: SAVED });
	vi.spyOn(api, 'put').mockResolvedValue({ data: SAVED });
	vi.spyOn(api, 'post').mockResolvedValue({ data: SAVED });
});

afterEach(() => {
	vi.restoreAllMocks();
});

const open = (page: ReactElement) =>
	render(
		<Provider store={store}>
			<MemoryRouter initialEntries={['/1']}>
				<Routes>
					<Route path="/:id" element={page} />
					<Route path="*" element={null} />
				</Routes>
			</MemoryRouter>
		</Provider>,
	);
const save = () => fireEvent.click(screen.getByRole('button', { name: /^(Create|Update|Save)$/ }));
const fill = async (label: string, value: string) =>
	fireEvent.change(await screen.findByLabelText(label), { target: { value } });

const AMENITIES = 'Amenities (comma separated)';
const CREATE = <CreateAccommodation key="page" />;
const EDIT = <EditMyAccommodation key="page" />;
const ADMIN = <AdminEditAccommodation key="page" />;

it.each<[string, ReactElement]>([
	['the owner', EDIT],
	['the manager', ADMIN],
])('a saved zero coordinate stays zero: %s', async (_, page) => {
	open(page);
	await screen.findByDisplayValue('Saved');
	save();

	await waitFor(() => expect(api.put).toHaveBeenCalled());
	expect(vi.mocked(api.put).mock.calls[0][1]).toMatchObject({ latitude: '0', longitude: '0' });
});

it.each<[string, ReactElement, string, string, string]>([
	[
		'a new listing',
		CREATE,
		'Street / district',
		'a'.repeat(200),
		'The whole address can have at most 200',
	],
	[
		'a new listing',
		CREATE,
		'Number of bedrooms (e.g., 1)',
		'a'.repeat(21),
		'At most 20 characters',
	],
	['own listing', EDIT, 'Location', 'a'.repeat(200), 'The whole address can have at most 200'],
	['own listing', EDIT, 'Number of bedrooms (e.g., 1)', 'a'.repeat(21), 'At most 20 characters'],
	['the manager', ADMIN, 'Number of bedrooms', '1'.repeat(21), 'At most 20 characters'],
	['own listing', EDIT, AMENITIES, 'a'.repeat(51), 'Each amenity can have at most 50'],
	['the manager', ADMIN, 'Location', 'a'.repeat(201), 'The whole address can have at most 200'],
	['the manager', ADMIN, 'Latitude', '12abc', 'Latitude must be a number'],
	['the manager', ADMIN, 'Longitude', '181', 'Longitude must be a number'],
	['the manager', ADMIN, AMENITIES, ' , ', 'At least one amenity'],
])('%s: a bad field says what is wrong', async (_, page, label, value, message) => {
	open(page);
	await fill('Name', 'House');
	await fill('City', 'Kyiv');
	await fill('Price per night', '100');
	await fill(AMENITIES, 'wifi');
	await fill(label, value);
	save();

	expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
	expect(api.post).not.toHaveBeenCalled();
	expect(api.put).not.toHaveBeenCalled();
});

it.each<[string, ReactElement, string, string]>([
	['a new listing', CREATE, 'Region', 'Street / district'],
	['a new listing', CREATE, 'House number', 'Street / district'],
	['a new listing', CREATE, 'Apartment / office', 'Street / district'],
	['a new listing', CREATE, 'City', 'Street / district'],
	['own listing', EDIT, 'Region', 'Location'],
	['own listing', EDIT, 'City', 'Location'],
])(
	'%s: the address error goes when another part of the address is shorter',
	async (_, page, part, label) => {
		open(page);
		await fill('Name', 'House');
		await fill('City', 'Kyiv');
		await fill('Price per night', '100');
		await fill(AMENITIES, 'wifi');
		await fill(label, 'a'.repeat(120));
		await fill(part, 'b'.repeat(100));
		save();
		expect(await screen.findByText(/The whole address can have at most/)).toBeInTheDocument();

		await fill(part, '1');

		await waitFor(() =>
			expect(screen.queryByText(/The whole address can have at most/)).not.toBeInTheDocument(),
		);
	},
);

it.each<[string, string, ReactElement]>([
	['a new listing', 'Latitude', CREATE],
	['a new listing', 'Longitude', CREATE],
	['own listing', 'Latitude', EDIT],
	['own listing', 'Longitude', EDIT],
])('%s: a bad %s on the map says so until a good one is chosen', async (_, field, page) => {
	open(page);
	const message = new RegExp(`${field} must be a number`);
	fireEvent.click(await screen.findByRole('button', { name: `Bad ${field}` }));
	expect(await screen.findByText(message)).toBeInTheDocument();

	fireEvent.click(screen.getByRole('button', { name: 'Good point' }));

	await waitFor(() => expect(screen.queryByText(message)).not.toBeInTheDocument());
});
