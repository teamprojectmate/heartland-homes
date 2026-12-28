import '../../i18n';
import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import { loadAdminAccommodations } from '../../store/slices/accommodationsSlice';
import { store } from '../../store/store';
import Home from '../Home';
import Accommodations from './Accommodations';

// The map needs a real browser
vi.mock('../../components/BaseMap', () => ({
	default: ({ items }: { items: { id: number; name: string }[] }) => (
		<ul aria-label="map">
			{items.map(({ id, name }) => (
				<li key={id}>{`Pin ${name}`}</li>
			))}
		</ul>
	),
}));

const TOTAL_PAGES = 3;
type Query = { page: number; size: number; city?: string };
type Sent = { params: Query; signal: AbortSignal };

const answer = ({ page, size, city }: Query, totalPages = TOTAL_PAGES) => ({
	data: {
		content:
			page < totalPages
				? [{ id: page + 1, name: `${city || 'Any'} ${page + 1}`, type: 'HOTEL' }]
				: [],
		page,
		size,
		totalElements: totalPages,
		totalPages,
	},
});

// jsdom does not scroll
const scrollIntoView = vi.fn();
Element.prototype.scrollIntoView = scrollIntoView;

const get = vi.spyOn(api, 'get');
const sent = () => get.mock.calls.map(([, config]) => config as Sent);
const lastQuery = () => sent()[sent().length - 1].params;

const open = (...addresses: string[]) => {
	const router = createMemoryRouter(
		[
			{ path: '/', element: <Home /> },
			{ path: '/accommodations', element: <Accommodations /> },
			{ path: '/away', element: <p>Away</p> },
		],
		{ initialEntries: addresses },
	);
	render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return router;
};

/** Collects every text that appears on the page, also one that is there only for a moment. */
const watchTexts = () => {
	const shown: (string | null)[] = [];
	const collect = (records: MutationRecord[]) => {
		for (const { addedNodes, removedNodes } of records) {
			for (const node of [...addedNodes, ...removedNodes]) shown.push(node.textContent);
		}
	};
	const observer = new MutationObserver(collect);
	observer.observe(document.body, { childList: true, subtree: true });
	return () => {
		collect(observer.takeRecords());
		observer.disconnect();
		return shown.join();
	};
};

const addressOf = (router: ReturnType<typeof open>) =>
	router.state.location.pathname + router.state.location.search;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const choose = (field: string, option: string) => {
	press(field);
	fireEvent.click(within(screen.getByRole('listbox')).getByText(option));
};

beforeEach(() => {
	get.mockReset();
	scrollIntoView.mockClear();
	get.mockImplementation(async (_, config) => answer((config as Sent).params));
});

afterEach(() => {
	configure({ reactStrictMode: false });
});

describe('the address owns the search', () => {
	it('sends what the address says and shows it in the filters', async () => {
		open('/accommodations?city=Львів&type=COTTAGE&minDailyRate=100&page=2');

		expect(await screen.findByText('Lviv 2')).toBeInTheDocument();
		expect(get).toHaveBeenCalledTimes(1);
		expect(lastQuery()).toEqual({
			city: 'Lviv',
			type: 'COTTAGE',
			minDailyRate: '100',
			page: 1,
			size: 10,
			status: 'PERMITTED',
		});
		expect(screen.getByRole('button', { name: 'City' })).toHaveTextContent('Lviv');
		expect(screen.getByRole('button', { name: 'Type' })).toHaveTextContent('Cottage');
	});

	it('drops bad values from the request and from the address, in one request', async () => {
		const router = open('/away', '/accommodations?type=XYZ&minDailyRate=abc&page=-1&city=Kyiv');

		expect(await screen.findByText('Kyiv 1')).toBeInTheDocument();
		expect(addressOf(router)).toBe('/accommodations?city=Kyiv');
		expect(sent().map(({ params }) => params)).toEqual([
			{ city: 'Kyiv', page: 0, size: 10, status: 'PERMITTED' },
		]);

		await act(() => router.navigate(-1));
		expect(addressOf(router)).toBe('/away');
	});

	it('writes the pages to the address and returns through the history', async () => {
		const router = open('/accommodations?city=Kyiv');
		await screen.findByText('Kyiv 1');

		press('Next');
		expect(await screen.findByText('Kyiv 2')).toBeInTheDocument();
		expect(addressOf(router)).toBe('/accommodations?city=Kyiv&page=2');
		expect(scrollIntoView.mock.contexts).toEqual([screen.getByRole('heading', { level: 2 })]);

		await act(() => router.navigate(-1));
		expect(await screen.findByText('Kyiv 1')).toBeInTheDocument();
		await act(() => router.navigate(1));
		expect(await screen.findByText('Kyiv 2')).toBeInTheDocument();
	});

	it('returns to the first page with a new filter; a removed filter leaves the request', async () => {
		const router = open('/accommodations?type=HOTEL&page=2');
		await screen.findByText('Any 2');

		choose('Type', 'Any');
		choose('City', 'Odesa');
		press('Apply');
		expect(await screen.findByText('Odesa 1')).toBeInTheDocument();
		expect(addressOf(router)).toBe('/accommodations?city=Odesa');
		expect(lastQuery()).toEqual({ city: 'Odesa', page: 0, size: 10, status: 'PERMITTED' });

		press('Reset');
		expect(await screen.findByText('Any 1')).toBeInTheDocument();
		expect(addressOf(router)).toBe('/accommodations');

		await act(() => router.navigate(-2));
		expect(await screen.findByText('Any 2')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Type' })).toHaveTextContent('Hotel');
	});

	it('opens the last page instead of a page after it, without a step in the history', async () => {
		const router = open('/away', '/accommodations?page=99');

		expect(await screen.findByText('Any 3')).toBeInTheDocument();
		expect(addressOf(router)).toBe('/accommodations?page=3');
		await act(() => router.navigate(-1));
		expect(addressOf(router)).toBe('/away');
	});

	it('never says "nothing found" on the way to the last page', async () => {
		const shownTexts = watchTexts();
		let answerLastPage = () => {};
		get.mockImplementationOnce(async (_, config) => answer((config as Sent).params));
		get.mockImplementationOnce(
			(_, config) =>
				new Promise((resolve) => {
					answerLastPage = () => resolve(answer((config as Sent).params));
				}),
		);
		open('/accommodations?page=99');
		await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
		await act(async () => answerLastPage());
		expect(screen.getByText('Any 3')).toBeInTheDocument();

		const shown = shownTexts();
		expect(shown).toContain('Any 3');
		expect(shown).not.toContain('No accommodations found');
	});

	it('says "nothing found" when there is nothing at all', async () => {
		get.mockImplementation(async (_, config) => answer((config as Sent).params, 0));
		open('/accommodations?city=Kyiv');
		expect(await screen.findByText('No accommodations found')).toBeInTheDocument();
	});

	it('takes the search from the home page', async () => {
		const router = open('/');
		await screen.findByText('Any 1');
		expect(lastQuery()).toEqual({ page: 0, size: 3, status: 'PERMITTED' });

		choose('Where', 'Kharkiv');
		fireEvent.change(screen.getByLabelText('Min price'), { target: { value: '50' } });
		press('Search');
		expect(await screen.findByText('Kharkiv 1')).toBeInTheDocument();
		expect(addressOf(router)).toBe('/accommodations?city=Kharkiv&minDailyRate=50');
	});
});

describe('one list for four pages', () => {
	it('cancels the old request, and its late answer does not replace the new list', async () => {
		let answerLate = () => {};
		get.mockImplementationOnce(
			(_, config) =>
				new Promise((resolve) => {
					answerLate = () => resolve(answer((config as Sent).params));
				}),
		);
		const router = open('/accommodations?city=Kyiv');
		await act(() => router.navigate('/accommodations?city=Lviv'));
		expect(await screen.findByText('Lviv 1')).toBeInTheDocument();
		expect(sent()[0].signal.aborted).toBe(true);

		await act(async () => answerLate());
		expect(screen.getByText('Lviv 1')).toBeInTheDocument();
	});

	it('keeps loading when the cancelled request reports after the new one has started', async () => {
		get.mockImplementation(() => new Promise(() => {}));
		const router = open('/accommodations?city=Kyiv');
		await act(() => router.navigate('/accommodations?city=Lviv'));
		expect(get).toHaveBeenCalledTimes(2);
		expect(store.getState().accommodations).toMatchObject({ loading: true, loadError: null });
	});

	it('cancels the request of a closed page', async () => {
		get.mockImplementation(() => new Promise(() => {}));
		const router = open('/accommodations');
		await act(() => router.navigate('/away'));
		expect(sent()[0].signal.aborted).toBe(true);
		expect(store.getState().accommodations).toMatchObject({ loading: false, loadError: null });
	});

	it.each([
		['the search', '/accommodations'],
		['the home page', '/'],
	])('%s never shows the list of the manager, not even on the map', async (_, address) => {
		get.mockResolvedValueOnce(answer({ page: 0, size: 10, city: 'Rejected' }));
		await store.dispatch(loadAdminAccommodations({}));
		const shownTexts = watchTexts();
		open(address);
		await screen.findByText('Any 1');
		expect(shownTexts()).not.toContain('Rejected 1');
	});

	it('the home page never shows the result of an old search', async () => {
		const router = open('/accommodations?city=Kyiv');
		await screen.findByText('Kyiv 1');
		// Closed before the answer, so the store still holds the old result
		get.mockImplementationOnce(() => new Promise(() => {}));
		await act(() => router.navigate('/'));
		await act(() => router.navigate('/away'));
		const shownTexts = watchTexts();
		await act(() => router.navigate('/'));
		await screen.findByText('Any 1');
		expect(shownTexts()).not.toContain('Kyiv 1');
	});

	it('the map keeps its pins while the next page loads and loses them when the load fails', async () => {
		const router = open('/accommodations?city=Kyiv');
		expect(await screen.findByText('Pin Kyiv 1')).toBeInTheDocument();

		let fail = () => {};
		get.mockImplementationOnce(
			() =>
				new Promise((_, reject) => {
					fail = () => reject(new Error('down'));
				}),
		);
		await act(() => router.navigate('/accommodations?city=Odesa'));
		expect(screen.getByText('Pin Kyiv 1')).toBeInTheDocument();
		await act(async () => fail());
		expect(screen.queryByText('Pin Kyiv 1')).not.toBeInTheDocument();

		press('Try again');
		expect(await screen.findByText('Pin Odesa 1')).toBeInTheDocument();
	});

	it('works when React runs every effect twice', async () => {
		configure({ reactStrictMode: true });
		open('/accommodations?city=Kyiv&page=2');
		expect(await screen.findByText('Kyiv 2')).toBeInTheDocument();
	});
});
