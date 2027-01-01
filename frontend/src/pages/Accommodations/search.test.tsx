import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import i18n from '../../i18n';
import { store } from '../../store/store';
import { watchTexts } from '../../test/watchTexts';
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
		expect(screen.getByRole('button', { name: 'Where' })).toHaveTextContent('Lviv');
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

		// Scrolled a moment earlier, the first page would be remembered at its heading
		let cardOfOldPage: HTMLElement | null | undefined;
		scrollIntoView.mockImplementationOnce(() => {
			cardOfOldPage = screen.queryByText('Kyiv 1');
		});
		press('Next');
		expect(await screen.findByText('Kyiv 2')).toBeInTheDocument();
		expect(addressOf(router)).toBe('/accommodations?city=Kyiv&page=2');
		expect(cardOfOldPage).toBeNull();
		expect(scrollIntoView.mock.contexts).toEqual([screen.getByRole('heading', { level: 1 })]);

		await act(() => router.navigate(-1));
		expect(await screen.findByText('Kyiv 1')).toBeInTheDocument();
		await act(() => router.navigate(1));
		expect(await screen.findByText('Kyiv 2')).toBeInTheDocument();
		expect(scrollIntoView).toHaveBeenCalledTimes(1);
	});

	it('comes back to the same place of the list, which scrolls next to the map', async () => {
		const router = open('/accommodations');
		await screen.findByText('Any 1');
		const list = () => document.querySelector('.accommodations-list-wrapper') as HTMLElement;
		list().scrollTop = 700;
		fireEvent.scroll(list());

		await act(() => router.navigate('/away'));
		await act(() => router.navigate(-1));
		expect(list().scrollTop).toBe(700);
	});

	it('returns to the first page with a new filter; a removed filter leaves the request', async () => {
		const router = open('/accommodations?type=HOTEL&page=2');
		await screen.findByText('Any 2');

		choose('Type', 'Any');
		choose('Where', 'Odesa');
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
		fireEvent.change(screen.getByLabelText('Guests'), { target: { value: '3' } });
		press('Search');
		expect(await screen.findByText('Kharkiv 1')).toBeInTheDocument();
		expect(addressOf(router)).toBe('/accommodations?city=Kharkiv&guests=3');
	});
});

describe('dates, guests and bedrooms', () => {
	const DATES = 'checkIn=2027-02-01&checkOut=2027-02-04';
	const pick = (label: string, day: string) => {
		const field = screen.getByLabelText(label);
		fireEvent.change(field, { target: { value: day } });
		fireEvent.blur(field);
	};
	const answerWith = (listing: object | null) =>
		get.mockImplementation(async (_, config) => {
			const { data } = answer((config as Sent).params, listing ? 1 : 0);
			return { data: { ...data, content: listing ? [{ ...data.content[0], ...listing }] : [] } };
		});

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-10T10:00:00Z') });
	});
	afterEach(async () => {
		vi.useRealTimers();
		await i18n.changeLanguage('en');
	});

	it('come from the address to the request and to the fields, also after a reload', async () => {
		open(`/accommodations?${DATES}&guests=2&bedrooms=1`);
		await screen.findByText('Any 1');

		expect(get).toHaveBeenCalledTimes(1);
		expect(screen.getByRole('heading', { level: 2, name: 'Any 1' })).toBeInTheDocument();
		expect(lastQuery()).toEqual({
			checkIn: '2027-02-01',
			checkOut: '2027-02-04',
			guests: '2',
			bedrooms: '1',
			page: 0,
			size: 10,
			status: 'PERMITTED',
		});
		expect(screen.getByLabelText('Check-in')).toHaveValue('01 Feb 2027');
		expect(screen.getByLabelText('Check-out')).toHaveValue('04 Feb 2027');
		expect(screen.getByLabelText('Guests')).toHaveValue(2);
		expect(screen.getByLabelText('Bedrooms from')).toHaveValue(1);
	});

	it('are chosen on the home page and lead to the list', async () => {
		const router = open('/');
		await screen.findByText('Any 1');
		pick('Check-in', '01 Feb 2027');
		pick('Check-out', '04 Feb 2027');
		press('Search');
		await waitFor(() => expect(addressOf(router)).toBe(`/accommodations?${DATES}`));
	});

	it.each([
		['Check-in', '01 Feb 2027', 'Choose a check-out date too.'],
		['Check-out', '04 Feb 2027', 'Choose a check-in date too.'],
	])('only %s: the form asks for the other and does not search', async (label, day, hint) => {
		const router = open('/accommodations');
		await screen.findByText('Any 1');
		pick(label, day);
		press('Apply');

		expect(screen.getByRole('alert')).toHaveTextContent(hint);
		const other = label === 'Check-in' ? 'Check-out' : 'Check-in';
		expect(screen.getByLabelText(other)).toHaveAccessibleDescription(hint);
		expect(screen.getByLabelText(other)).toBeInvalid();
		expect(screen.getByLabelText(label)).toBeValid();
		expect(get).toHaveBeenCalledTimes(1);
		expect(addressOf(router)).toBe('/accommodations');

		pick(label, '');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it.each([
		'05.02.2027',
		'5.2.2027',
		'05/02/2027',
		'05-02-2027',
		'05 02 2027',
		'2027-02-05',
		'05 Feb 2027',
	])('%s is typed: 5 February', async (day) => {
		open('/accommodations');
		await screen.findByText('Any 1');
		pick('Check-in', day);
		expect(screen.getByLabelText('Check-in')).toHaveValue('05 Feb 2027');
	});

	it('wrong ones leave the address before the only request', async () => {
		const router = open('/accommodations?checkIn=2027-02-30&checkOut=2027-03-02&guests=0');
		await screen.findByText('Any 1');
		expect(get).toHaveBeenCalledTimes(1);
		expect(lastQuery()).toEqual({ page: 0, size: 10, status: 'PERMITTED' });
		await waitFor(() => expect(addressOf(router)).toBe('/accommodations'));
	});

	it.each([
		['Check-in', '09 Jan 2027'],
		['Check-in', '11 Jan 2028'],
		['Check-out', '10 Jan 2027'],
		['Check-out', '11 Mar 2028'],
	])('%s does not take %s, a day outside the limits', async (label, day) => {
		open('/accommodations');
		await screen.findByText('Any 1');
		pick(label, day);
		expect(screen.getByLabelText(label)).toHaveValue('');
	});

	it('check-out is at most 60 nights after check-in', async () => {
		open('/accommodations');
		await screen.findByText('Any 1');
		pick('Check-in', '01 Feb 2027');
		pick('Check-out', '03 Apr 2027');
		expect(screen.getByLabelText('Check-out')).toHaveValue('');
		pick('Check-out', '02 Apr 2027');
		expect(screen.getByLabelText('Check-out')).toHaveValue('02 Apr 2027');
	});

	it('Reset empties a date that was never searched, and its message', async () => {
		open('/accommodations');
		await screen.findByText('Any 1');
		pick('Check-in', '01 Feb 2027');
		press('Apply');
		press('Reset');
		expect(screen.getByLabelText('Check-in')).toHaveValue('');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
	});

	it('are shown in the language of the page', async () => {
		await i18n.changeLanguage('uk');
		open(`/accommodations?${DATES}`);
		expect(await screen.findByLabelText('Заїзд')).toHaveValue('01 лют. 2027');
	});

	it('come back with the browser', async () => {
		const router = open(`/accommodations?${DATES}&guests=2`);
		await screen.findByText('Any 1');
		press('Reset');
		await waitFor(() => expect(addressOf(router)).toBe('/accommodations'));
		expect(screen.getByLabelText('Check-in')).toHaveValue('');

		await act(() => router.navigate(-1));
		await waitFor(() => expect(lastQuery()).toMatchObject({ checkIn: '2027-02-01', guests: '2' }));
		expect(screen.getByLabelText('Check-in')).toHaveValue('01 Feb 2027');
		expect(screen.getByLabelText('Check-out')).toHaveValue('04 Feb 2027');
		expect(screen.getByLabelText('Guests')).toHaveValue(2);
	});

	it('a new check-in after the check-out clears the check-out', async () => {
		open(`/accommodations?${DATES}`);
		await screen.findByText('Any 1');
		pick('Check-in', '02 Feb 2027');
		expect(screen.getByLabelText('Check-out')).toHaveValue('04 Feb 2027');
		pick('Check-in', '10 Feb 2027');
		expect(screen.getByLabelText('Check-out')).toHaveValue('');
	});

	it('the card shows the total of the API and keeps the dates and the guests in its link', async () => {
		// Not 3 × 200: the page must not count by itself
		answerWith({ dailyRate: 200, stay: { nights: 3, total: 599.97 } });
		open(`/accommodations?city=Kyiv&${DATES}&guests=2`);

		const total = (await screen.findByText(/^599\.97/)).parentElement;
		expect(total).toHaveTextContent('599.97 UAH for 3 nights');
		expect(screen.getByText('Free cancellation until 31 Jan 2027, inclusive.')).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'More details' })).toHaveAttribute(
			'href',
			`/accommodations/1?${DATES}&guests=2`,
		);
		await act(() => i18n.changeLanguage('uk'));
		expect(total).toHaveTextContent('599,97 грн за 3 ночі');
	});

	it('nothing free: says so, and a button clears the filters', async () => {
		answerWith(null);
		const router = open(`/accommodations?${DATES}`);
		expect(await screen.findByText(/^No places are available for these dates/)).toBeInTheDocument();
		press('Clear all');
		expect(await screen.findByText('No accommodations found')).toBeInTheDocument();
		expect(addressOf(router)).toBe('/accommodations');
		expect(screen.getByRole('status')).toHaveFocus();
		expect(screen.queryByRole('button', { name: /^Clear/ })).not.toBeInTheDocument();
	});

	it('nothing found: first the filters go, then the city, the dates and the guests', async () => {
		answerWith(null);
		const asked = `/accommodations?city=Kyiv&${DATES}&guests=2`;
		const router = open(
			`${asked}&type=HOTEL&minDailyRate=1&maxDailyRate=5&bedrooms=1&amenities=Pool`,
		);
		fireEvent.click(await screen.findByRole('button', { name: 'Clear filters' }));
		await waitFor(() => expect(addressOf(router)).toBe(asked));
		expect(screen.getByRole('status')).toHaveFocus();

		fireEvent.click(await screen.findByRole('button', { name: 'Clear all' }));
		await waitFor(() => expect(addressOf(router)).toBe('/accommodations'));
	});

	it('the other filters are hidden until asked for, or open when the address has them', async () => {
		const router = open('/accommodations');
		await screen.findByText('Any 1');
		expect(screen.queryByLabelText('Bedrooms from')).not.toBeInTheDocument();
		press('More filters');
		fireEvent.change(screen.getByLabelText('Bedrooms from'), { target: { value: '2' } });
		press('Apply');
		await waitFor(() => expect(addressOf(router)).toBe('/accommodations?bedrooms=2'));
		press('Hide filters');
		expect(screen.getByRole('button', { name: 'More filters (1)' })).toBeInTheDocument();
		expect(screen.queryByLabelText('Bedrooms from')).not.toBeInTheDocument();
	});
});

describe('one list for three pages', () => {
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

describe('after Apply', () => {
	const putSummaryAt = (top: number) =>
		vi
			.spyOn(HTMLParagraphElement.prototype, 'getBoundingClientRect')
			.mockReturnValue({ top } as DOMRect);
	afterEach(() => vi.mocked(HTMLParagraphElement.prototype.getBoundingClientRect).mockRestore());

	it.each([
		['another search', 'Odesa'],
		['the same search again', 'Any city'],
	])('the page goes to results that are low on the screen: %s', async (_, city) => {
		putSummaryAt(window.innerHeight * 0.6);
		const router = open('/accommodations');
		await screen.findByText('Any 1');
		const key = router.state.location.key;
		// Scrolled a moment earlier, the old step of the history would be remembered there
		let keyOfScroll: string | undefined;
		scrollIntoView.mockImplementationOnce(() => {
			keyOfScroll = router.state.location.key;
		});

		choose('Where', city);
		press('Apply');
		await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
		expect(scrollIntoView.mock.contexts).toEqual([screen.getByRole('status')]);
		expect(keyOfScroll).not.toBe(key);
	});

	it('the page stays when the results are in sight, and when Reset goes to the heading', async () => {
		putSummaryAt(window.innerHeight * 0.4);
		open('/accommodations');
		await screen.findByText('Any 1');
		choose('Where', 'Odesa');
		press('Apply');
		await screen.findByText('Odesa 1');

		putSummaryAt(window.innerHeight * 0.6);
		press('Reset');
		await screen.findByText('Any 1');
		expect(scrollIntoView).not.toHaveBeenCalled();
		expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
	});

	it('the number of results is a new text in a place that was there before', async () => {
		putSummaryAt(0);
		open('/accommodations');
		const status = screen.getByRole('status');
		expect(status).toHaveTextContent('');
		await screen.findByText('Any 1');
		expect(status).toHaveTextContent('Found: 3');

		get.mockImplementation(async (_, config) => answer((config as Sent).params, 0));
		choose('Where', 'Odesa');
		press('Apply');
		await waitFor(() => expect(status).toHaveTextContent('No accommodations found'));
		expect(screen.getByRole('status')).toBe(status);
	});
});

describe('prices', () => {
	const setPrices = (from: string, to: string) => {
		fireEvent.change(screen.getByLabelText('Price from'), { target: { value: from } });
		fireEvent.change(screen.getByLabelText('Price to'), { target: { value: to } });
	};

	it('«from» above «to»: the form says so and does not search, also when they are hidden', async () => {
		const router = open('/accommodations');
		await screen.findByText('Any 1');
		press('More filters');
		setPrices('2000', '1000');
		fireEvent.click(screen.getByRole('button', { name: 'Hide filters' }));
		press('Apply');

		const hint = screen.getByRole('alert');
		expect(hint).toHaveTextContent('“Price from” is higher than “Price to”.');
		// The fields that have just opened push it down
		expect(scrollIntoView.mock.contexts).toEqual([hint]);
		for (const name of ['Price from', 'Price to']) {
			expect(screen.getByLabelText(name)).toBeInvalid();
			expect(screen.getByLabelText(name)).toHaveAccessibleDescription(/is higher than/);
		}
		expect(get).toHaveBeenCalledTimes(1);

		setPrices('1000', '1000');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.getByLabelText('Price from')).toBeValid();
		press('Apply');
		await waitFor(() =>
			expect(addressOf(router)).toBe('/accommodations?minDailyRate=1000&maxDailyRate=1000'),
		);
		// As texts «900» is above «1000»
		setPrices('900', '1000');
		press('Apply');
		await waitFor(() =>
			expect(addressOf(router)).toBe('/accommodations?minDailyRate=900&maxDailyRate=1000'),
		);
	});
});

describe('the list of cities with a keyboard', () => {
	const openList = async () => {
		const router = open('/accommodations?city=Lviv');
		await screen.findByText('Lviv 1');
		const button = screen.getByRole('button', { name: 'Where' });
		button.focus();
		await userEvent.keyboard('{Enter}');
		return { router, button };
	};
	const focused = () => document.activeElement?.textContent?.trim();

	it('opens on the chosen city, and the arrows, Home and End move inside it', async () => {
		await openList();
		expect(screen.getByRole('listbox', { name: 'Where' })).toBeInTheDocument();
		expect(focused()).toBe('Lviv');
		await userEvent.keyboard('{ArrowDown}');
		expect(focused()).toBe('Odesa');
		await userEvent.keyboard('{ArrowUp}{ArrowUp}');
		expect(focused()).toBe('Kyiv');
		await userEvent.keyboard('{End}{ArrowDown}');
		expect(focused()).toBe('Kharkiv');
		await userEvent.keyboard('{Home}{ArrowUp}');
		expect(focused()).toBe('Any city');
	});

	it('Escape closes it, changes nothing and returns to the button', async () => {
		const { button } = await openList();
		await userEvent.keyboard('{ArrowDown}{Escape}');
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
		expect(button).toHaveFocus();
		expect(button).toHaveTextContent('Lviv');
	});

	it.each(['{Enter}', ' '])(
		'«%s» chooses, returns to the button and does not search',
		async (key) => {
			const { button } = await openList();
			await userEvent.keyboard(`{ArrowDown}${key}`);
			expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
			expect(button).toHaveFocus();
			expect(button).toHaveTextContent('Odesa');
			expect(get).toHaveBeenCalledTimes(1);
		},
	);

	it('a key pressed on the list itself, not on a city, chooses nothing', async () => {
		await openList();
		const list = screen.getByRole('listbox');
		act(() => list.focus());
		await userEvent.keyboard('{Enter}');
		expect(list).toBeInTheDocument();
		await userEvent.keyboard('{ArrowDown}');
		expect(focused()).toBe('Any city');
	});

	it('Tab closes it: from the button the browser goes on to the next field', async () => {
		const { button } = await openList();
		// `true`: the browser does its own step after this
		expect(fireEvent.keyDown(document.activeElement as Element, { key: 'Tab' })).toBe(true);
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
		expect(button).toHaveFocus();
	});
});
