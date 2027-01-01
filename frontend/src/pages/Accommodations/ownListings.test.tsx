import '../../i18n';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import PageWrapper from '../../components/PageWrapper';
import { loadAccommodations } from '../../store/slices/accommodationsSlice';
import { store } from '../../store/store';
import { answerQuestion } from '../../test/answerQuestion';
import { watchTexts } from '../../test/watchTexts';
import { NO_FILTERS } from '../../utils/accommodationSearch';
import AdminEditAccommodation from '../Admin/AdminEditAccommodation';
import CreateAccommodation from './CreateAccommodation';
import EditMyAccommodation from './EditMyAccommodation';
import MyAccommodations from './MyAccommodations';

// The map needs a real browser
vi.mock('../../components/MapPicker', () => ({ default: () => null }));

const LISTING = {
	id: 7,
	name: 'Old house',
	type: 'HOUSE',
	city: 'Kyiv',
	location: 'Kyiv region, Main street 1',
	size: '50',
	amenities: ['WiFi'],
	dailyRate: 100,
	status: 'PERMITTED',
	image: 'http://example.com/photo.jpg',
};

const get = vi.spyOn(api, 'get');
const post = vi.spyOn(api, 'post');
const put = vi.spyOn(api, 'put');
const remove = vi.spyOn(api, 'delete');

const open = (page: ReactElement) =>
	render(
		<Provider store={store}>
			<MemoryRouter initialEntries={['/edit/7']}>
				<Routes>
					<Route path="/edit/:id" element={page} />
					<Route path="*" element={null} />
				</Routes>
			</MemoryRouter>
		</Provider>,
	);

beforeEach(() => {
	for (const request of [get, post, put]) request.mockReset().mockResolvedValue({ data: LISTING });
});

describe('My accommodations', () => {
	it('shows the plain list that the API sends', async () => {
		get.mockResolvedValue({ data: [LISTING, { ...LISTING, id: 8, name: 'New house' }] });
		open(<MyAccommodations />);

		expect(await screen.findByText('Old house')).toBeInTheDocument();
		expect(screen.getByText('New house')).toBeInTheDocument();
		expect(screen.getAllByText('Permitted')).toHaveLength(2);
		expect(get.mock.calls[0][0]).toBe('/accommodations/me');
	});

	it('never shows the listings that the search has left', async () => {
		const found = { ...LISTING, id: 9, name: 'Foreign house' };
		get.mockResolvedValue({ data: { content: [found], totalPages: 1, totalElements: 1 } });
		await store.dispatch(loadAccommodations({ filters: NO_FILTERS, page: 0, size: 10 }));
		expect(store.getState().accommodations.items).toEqual([found]);
		get.mockResolvedValue({ data: [LISTING] });

		const shownTexts = watchTexts();
		open(<MyAccommodations />);
		await screen.findByText('Old house');

		const shown = shownTexts();
		expect(shown).toContain('Old house');
		expect(shown).not.toContain('Foreign house');
	});

	it('says why the API refuses to delete a listing, and keeps it', async () => {
		get.mockResolvedValue({ data: [LISTING] });
		const message = 'Accommodation has paid bookings';
		remove.mockRejectedValue({ response: { status: 409, data: { message } } });
		const { container } = open(
			<PageWrapper>
				<MyAccommodations />
			</PageWrapper>,
		);
		await screen.findByText('Old house');

		fireEvent.click(container.querySelector('.btn-danger') as HTMLElement);
		expect(await answerQuestion('yes')).toContain('Old house');
		expect(await screen.findByText(message)).toBeInTheDocument();
		expect(remove).toHaveBeenCalledWith('/accommodations/7');
		expect(screen.getByText('Old house')).toBeInTheDocument();
	});
});

describe('the picture address in a form', () => {
	const ONLY_HTTPS = 'The picture address must start with https://';
	const submit = (container: HTMLElement) =>
		fireEvent.submit(container.querySelector('form') as HTMLFormElement);

	it.each([
		['the owner', <EditMyAccommodation key="page" />],
		['the manager', <AdminEditAccommodation key="page" />],
	])('is refused without https and saved with it: %s', async (_, page) => {
		const { container } = open(page);
		await screen.findByDisplayValue('Old house');
		const image = screen.getByDisplayValue(LISTING.image);

		submit(container);
		expect(await screen.findByText(ONLY_HTTPS)).toBeInTheDocument();
		expect(put).not.toHaveBeenCalled();

		fireEvent.change(image, { target: { value: ' https://example.com/photo.jpg ' } });
		submit(container);
		await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
		expect(put.mock.calls[0][1]).toMatchObject({ image: 'https://example.com/photo.jpg' });
	});

	it('is refused without https in a new listing, and may be empty', async () => {
		const { container } = open(<CreateAccommodation />);
		const fill = (name: string, value: string) =>
			fireEvent.change(container.querySelector(`[name="${name}"]`) as HTMLElement, {
				target: { value },
			});
		fill('name', 'New house');
		fill('type', 'HOUSE');
		fill('city', 'Kyiv');
		fill('amenities', 'WiFi');
		fill('dailyRate', '100');
		fill('image', 'example.com/photo.jpg');
		submit(container);

		expect(await screen.findByText(ONLY_HTTPS)).toBeInTheDocument();
		expect(post).not.toHaveBeenCalled();

		fill('image', '');
		submit(container);
		await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
	});
});
