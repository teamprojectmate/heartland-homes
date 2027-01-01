import { fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import '../../i18n';
import { store } from '../../store/store';
import { answerQuestion } from '../../test/answerQuestion';
import MyAccommodations from './MyAccommodations';

const listings = Array.from({ length: 23 }, (_, index) => ({
	id: index + 1,
	name: `House ${index + 1}`,
	city: 'Kyiv',
	dailyRate: 100,
	status: index % 2 ? 'PERMITTED' : 'REJECTED',
}));

const get = vi.spyOn(api, 'get');
const remove = vi.spyOn(api, 'delete');

type Sent = { params: { page: number; size: number } };
const ANSWERS = {
	'pages of the new API': ({ params: { page, size } }: Sent) => ({
		content: listings.slice(page * size, (page + 1) * size),
		totalPages: Math.ceil(listings.length / size),
	}),
	'the whole list of the old API': () => listings,
};

beforeEach(() => {
	get.mockReset();
	remove.mockReset();
	store.dispatch({ type: 'auth/setUser', payload: { id: 1, role: 'CUSTOMER' } });
});

const open = (address: string) => {
	const router = createMemoryRouter(
		[
			{ path: '/my-accommodations', element: <MyAccommodations /> },
			{ path: '*', element: null },
		],
		{ initialEntries: [address] },
	);
	render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return router;
};
const rowOf = async (name: string) =>
	within((await screen.findByText(name)).closest('tr') as HTMLElement);

describe.each(Object.entries(ANSWERS))('own listings from %s', (_, answer) => {
	beforeEach(() => {
		get.mockImplementation(async (_url, config) => ({ data: answer(config as Sent) }));
	});

	it('come in pages that live in the address', async () => {
		const router = open('/my-accommodations');
		await screen.findByText('House 10');
		expect(screen.queryByText('House 11')).not.toBeInTheDocument();
		expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
		expect(get).toHaveBeenCalledExactlyOnceWith(
			'/accommodations/me',
			expect.objectContaining({ params: { page: 0, size: 10 } }),
		);

		fireEvent.click(screen.getByRole('button', { name: 'Next' }));
		await screen.findByText('House 11');
		expect(router.state.location.search).toBe('?page=2');
		expect(screen.queryByText('House 10')).not.toBeInTheDocument();
	});

	it('a page past the end becomes the last one', async () => {
		const router = open('/my-accommodations?page=9');
		await screen.findByText('House 23');
		expect(router.state.location.search).toBe('?page=3');
	});
});

it('the form knows the page of the list it was opened from', async () => {
	get.mockImplementation(async () => ({ data: listings }));
	const router = open('/my-accommodations?page=2');
	fireEvent.click((await rowOf('House 11')).getByRole('link', { name: 'Edit' }));
	expect(router.state.location).toMatchObject({
		pathname: '/my-accommodations/edit/11',
		state: { list: '/my-accommodations?page=2' },
	});
});

it('says why the API refuses to delete a listing, and keeps it', async () => {
	get.mockResolvedValue({ data: listings });
	const message = 'Accommodation has paid bookings';
	remove.mockRejectedValue({ response: { status: 409, data: { message } } });
	open('/my-accommodations');

	fireEvent.click((await rowOf('House 1')).getByRole('button', { name: 'Delete' }));
	expect(await answerQuestion('yes')).toContain('House 1');
	expect(await screen.findByText(message)).toBeInTheDocument();
	expect(remove).toHaveBeenCalledExactlyOnceWith('/accommodations/1');
	expect(screen.getByText('House 1')).toBeInTheDocument();
});

it('a person without listings is told so and can add one', async () => {
	get.mockResolvedValue({ data: [] });
	open('/my-accommodations');
	expect(await screen.findByText(/not registered any/)).toBeInTheDocument();
	expect(screen.getByRole('link', { name: 'Add Accommodation' })).toHaveAttribute(
		'href',
		'/accommodations/new',
	);
});
