import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import i18n from '../../i18n';
import { store } from '../../store/store';
import Accommodations from './Accommodations';

// The map needs a real browser
vi.mock('../../components/BaseMap', () => ({ default: () => null }));

type Params = { amenities?: string; page: number; size: number };

const get = vi.spyOn(api, 'get');
const lastParams = () => (get.mock.lastCall as [string, { params: Params }])[1].params;

/** One listing, named after the search that found it. */
const answerWith = (totalPages: number) =>
	get.mockImplementation(async (_, config) => {
		const { amenities, page, size } = (config as { params: Params }).params;
		const found = { id: 1, name: `Found by ${amenities ?? 'nothing'}`, type: 'HOTEL' };
		const content = page < totalPages ? [found] : [];
		return { data: { content, page, size, totalElements: totalPages, totalPages } };
	});

const open = async (address: string, name: string) => {
	const router = createMemoryRouter([{ path: '/accommodations', element: <Accommodations /> }], {
		initialEntries: [address],
	});
	render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	await screen.findByText(name);
	return router;
};

const amenitiesOf = (router: Awaited<ReturnType<typeof open>>) =>
	new URLSearchParams(router.state.location.search).get('amenities');
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const box = (name: string) => screen.getByRole('checkbox', { name });
const boxes = () => within(screen.getByRole('group', { name: /Amenities|Зручності/ }));
const namesOf = (inputs: HTMLInputElement[]) =>
	inputs.map((input) => input.labels?.[0].textContent);
const ticked = () => namesOf(screen.getAllByRole('checkbox', { checked: true }));

beforeEach(() => {
	get.mockReset();
	answerWith(2);
});
afterEach(() => i18n.changeLanguage('en'));

describe('the filter by amenities', () => {
	it('has eight tick boxes with names in the language of the page', async () => {
		await open('/accommodations', 'Found by nothing');
		expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
		press('More filters');
		const names = () => namesOf(boxes().getAllByRole('checkbox'));
		expect(names()).toEqual([
			'Wi-Fi',
			'Kitchen',
			'Parking',
			'Air Conditioning',
			'Washing Machine',
			'Pool',
			'Shelter',
			'Generator',
		]);

		await act(() => i18n.changeLanguage('uk'));
		expect(names()).toEqual([
			'Wi-Fi',
			'Кухня',
			'Парковка',
			'Кондиціонер',
			'Пральна машина',
			'Басейн',
			'Укриття',
			'Генератор',
		]);
	});

	it('searches by all the ticked ones only after Apply, from the first page', async () => {
		const router = await open('/accommodations?page=2', 'Found by nothing');
		press('More filters');
		fireEvent.click(box('Shelter'));
		fireEvent.click(box('Pool'));
		fireEvent.click(box('Parking'));
		fireEvent.click(box('Pool'));
		expect(ticked()).toEqual(['Parking', 'Shelter']);
		expect(get).toHaveBeenCalledTimes(1);

		press('Apply');
		expect(await screen.findByText('Found by Parking,Shelter')).toBeInTheDocument();
		expect(lastParams()).toEqual({
			amenities: 'Parking,Shelter',
			page: 0,
			size: 10,
			status: 'PERMITTED',
		});
		expect(router.state.location.search).toBe('?amenities=Parking%2CShelter');
	});

	it('has Apply after the last tick box: on a phone it is the next thing to see', async () => {
		await open('/accommodations', 'Found by nothing');
		press('More filters');
		const apply = screen.getByRole('button', { name: 'Apply' });
		expect(box('Generator').compareDocumentPosition(apply)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	});

	it('is ticked after a reload, and unknown names leave the address before the only request', async () => {
		const router = await open(
			'/accommodations?amenities=Shelter,Sauna,Parking,Shelter',
			'Found by Parking,Shelter',
		);
		expect(ticked()).toEqual(['Parking', 'Shelter']);
		expect(get).toHaveBeenCalledTimes(1);
		await waitFor(() => expect(amenitiesOf(router)).toBe('Parking,Shelter'));
	});

	it('comes back with the browser', async () => {
		const router = await open('/accommodations?amenities=Kitchen', 'Found by Kitchen');
		fireEvent.click(box('Kitchen'));
		fireEvent.click(box('Generator'));
		press('Apply');
		await screen.findByText('Found by Generator');

		await act(() => router.navigate(-1));
		expect(await screen.findByText('Found by Kitchen')).toBeInTheDocument();
		expect(ticked()).toEqual(['Kitchen']);
	});

	it('counts each applied amenity on the closed «More filters»', async () => {
		await open('/accommodations?bedrooms=2&amenities=Parking,Shelter', 'Found by Parking,Shelter');
		fireEvent.click(box('Pool'));
		press('Hide filters');
		expect(
			screen.getByRole('button', {
				name: 'More filters (3) there are changes that are not applied',
			}),
		).toBeInTheDocument();
	});

	it('a dot on the closed button only while something is not applied', async () => {
		await open('/accommodations?amenities=Kitchen,Pool', 'Found by Kitchen,Pool');
		const dot = () => screen.queryByRole('img', { name: 'there are changes that are not applied' });
		const button = () => screen.getByRole('button', { name: /filters/ });
		expect(button()).toHaveAttribute('aria-controls', 'more-filters');
		// Off and on again: the order of the ticks is not a change
		fireEvent.click(box('Kitchen'));
		fireEvent.click(box('Kitchen'));
		fireEvent.click(button());
		expect(dot()).not.toBeInTheDocument();
		expect(button()).not.toHaveAttribute('aria-controls');

		fireEvent.click(button());
		fireEvent.click(box('Kitchen'));
		expect(dot()).not.toBeInTheDocument();
		fireEvent.click(button());
		expect(dot()).toBeInTheDocument();
		press('Apply');
		await screen.findByText('Found by Pool');
		expect(dot()).not.toBeInTheDocument();
	});

	it('Reset empties it, also a tick that was never searched', async () => {
		const router = await open('/accommodations?amenities=Pool', 'Found by Pool');
		fireEvent.click(box('Kitchen'));
		press('Reset');
		expect(await screen.findByText('Found by nothing')).toBeInTheDocument();
		expect(screen.queryByRole('checkbox', { checked: true })).not.toBeInTheDocument();
		expect(router.state.location.search).toBe('');
		expect(lastParams()).not.toHaveProperty('amenities');

		fireEvent.click(box('Kitchen'));
		press('Reset');
		expect(box('Kitchen')).not.toBeChecked();
	});

	it('nothing found: a button clears it', async () => {
		answerWith(0);
		const router = await open('/accommodations?amenities=Pool', 'No accommodations found');
		press('Clear filters');
		await waitFor(() => expect(amenitiesOf(router)).toBeNull());
		expect(screen.queryByRole('checkbox', { checked: true })).not.toBeInTheDocument();
	});
});
