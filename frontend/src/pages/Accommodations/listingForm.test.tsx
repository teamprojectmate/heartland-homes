import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { lazy, type ReactElement } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, Link, Outlet, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import Header from '../../components/Header';
import i18n from '../../i18n';
import { personLeft } from '../../store/slices/authSlice';
import { store } from '../../store/store';
import { answerQuestion } from '../../test/answerQuestion';
import AdminEditAccommodation from '../Admin/AdminEditAccommodation';
import CreateAccommodation from './CreateAccommodation';
import EditMyAccommodation from './EditMyAccommodation';

// The map needs a real browser
vi.mock('../../components/MapPicker', () => ({
	default: ({ onSelect }: { onSelect: (point: object) => void }) => (
		<button type="button" onClick={() => onSelect({ latitude: '50.45', longitude: '30.52' })}>
			A point
		</button>
	),
}));

const LISTING = {
	id: 7,
	name: 'Old house',
	nameUk: 'Старий дім',
	type: 'COTTAGE',
	status: 'PERMITTED',
	city: 'Uzhhorod',
	location: 'Main street 1',
	locationUk: 'Головна, 1',
	latitude: 0,
	longitude: 0,
	size: '55 кв. м, 2 поверхи',
	bedrooms: 2,
	maxGuests: 4,
	amenities: ['WiFi', 'Table, chairs', 'Shared Kitchen'],
	dailyRate: 100,
	image: 'https://a.b/1.jpg',
	images: ['https://a.b/2.jpg', 'https://a.b/3.jpg', 'https://a.b/4.jpg', 'https://a.b/5.jpg'],
	description: 'A house',
	descriptionUk: 'Дім',
};
const { id, status, ...FIELDS } = LISTING;

const get = vi.spyOn(api, 'get');
const post = vi.spyOn(api, 'post');
const put = vi.spyOn(api, 'put');

beforeEach(() => {
	localStorage.setItem('theme', 'light'); // without it the page asks matchMedia, which jsdom lacks
	for (const request of [get, post, put]) request.mockReset().mockResolvedValue({ data: LISTING });
});

// Its file is still on the way
const SlowPage = lazy(() => new Promise<never>(() => {}));

const open = (page: ReactElement, role = 'CUSTOMER', list = '/list?page=2') => {
	store.dispatch({ type: 'auth/setUser', payload: { id: 1, role } });
	const site = (
		<>
			<Header />
			<Link to="/away">Away</Link>
			<Outlet />
		</>
	);
	const router = createMemoryRouter(
		[
			{
				element: site,
				children: [
					{ path: '/form/:id', element: page },
					{ path: '/slow', element: <SlowPage /> },
					{ path: '/away', element: <p>Another page</p> },
					{ path: '*', element: null },
				],
			},
		],
		{ initialEntries: ['/before', { pathname: '/form/7', state: { list } }] },
	);
	render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	const address = () => router.state.location.pathname + router.state.location.search;
	return { router, address };
};
const openOwn = async () => {
	const opened = open(<EditMyAccommodation />);
	await screen.findByDisplayValue('Old house');
	return opened;
};
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const fill = (label: string, value: string) =>
	fireEvent.change(field(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const save = () => act(async () => press('Save'));
const photoUrls = () =>
	screen.queryAllByLabelText<HTMLInputElement>(/^Address of photo/).map(({ value }) => value);

describe.each([
	['the owner', 'CUSTOMER', <EditMyAccommodation key="page" />],
	['the manager', 'MANAGER', <AdminEditAccommodation key="page" />],
])('a saved listing: %s', (_, role, page) => {
	it('is saved untouched as it was, and the list opens at its page', async () => {
		const { address } = open(page, role);
		await screen.findByDisplayValue('Old house');
		expect(screen.getByText(/55 кв\. м, 2 поверхи/)).toBeInTheDocument();
		expect(field('City')).toHaveValue('Uzhhorod');
		await save();

		expect(put).toHaveBeenCalledExactlyOnceWith('/accommodations/7', FIELDS);
		await waitFor(() => expect(address()).toBe('/list?page=2'));
	});

	it('takes every field', async () => {
		open(page, role);
		await screen.findByDisplayValue('Old house');
		fill('Name in English', ' New house ');
		fill('Name in Ukrainian', 'Новий дім');
		fill('Type', 'HOTEL');
		fill('Price per night, UAH', '2 600,50');
		fill('Area, m²', '37,5');
		fill('Bedrooms', '3');
		fill('Guests', '6');
		fill('City', 'Lviv');
		fill('Address in Ukrainian', 'вул. Нова, 2');
		fill('Address in English', 'New St, 2');
		press('A point');
		fireEvent.click(field('Wi-Fi'));
		fireEvent.click(field('Shelter'));
		fill('Other amenities', 'Sauna, парковка');
		fill('In Ukrainian', 'Опис');
		fill('In English', 'Text');
		await save();

		expect(put.mock.calls[0][1]).toEqual({
			name: 'New house',
			nameUk: 'Новий дім',
			type: 'HOTEL',
			dailyRate: 2600.5,
			size: '37.5m²',
			bedrooms: 3,
			maxGuests: 6,
			city: 'Lviv',
			locationUk: 'вул. Нова, 2',
			location: 'New St, 2',
			latitude: 50.45,
			longitude: 30.52,
			amenities: ['Shelter', 'Sauna', 'Parking'],
			descriptionUk: 'Опис',
			description: 'Text',
			image: LISTING.image,
			images: LISTING.images,
		});
	});
});

it('only the one who waits for a manager is told about it', async () => {
	const NOTE = /a manager checks the listing/;
	await openOwn();
	expect(screen.getByText(NOTE)).toBeInTheDocument();
});

it('a manager is not told about a check', async () => {
	open(<AdminEditAccommodation />, 'MANAGER');
	await screen.findByDisplayValue('Old house');
	expect(screen.queryByText(/a manager checks the listing/)).not.toBeInTheDocument();
});

describe('a new listing', () => {
	it('says what is missing next to each field, and goes to the first one', async () => {
		open(<CreateAccommodation />);
		await save();

		for (const [label, message] of [
			['Name in English', 'Name is required'],
			['Price per night, UAH', 'Daily rate is required'],
			['Guests', 'Enter a number'],
			['City', 'City is required'],
		]) {
			expect(field(label)).toBeInvalid();
			expect(field(label)).toHaveAccessibleDescription(expect.stringContaining(message));
		}
		expect(screen.getByRole('group', { name: /At least one/ })).toHaveAccessibleDescription(
			'At least one amenity is required',
		);
		expect(field('Name in English')).toHaveFocus();
		expect(post).not.toHaveBeenCalled();

		fill('Other amenities', 'Sauna');
		await waitFor(() =>
			expect(screen.queryByText('At least one amenity is required')).not.toBeInTheDocument(),
		);
	});

	it('is created with the least that is needed', async () => {
		const { address } = open(<CreateAccommodation />);
		fill('Name in English', 'House');
		fill('Price per night, UAH', '100');
		fill('Guests', '2');
		fill('City', 'Kyiv');
		fireEvent.click(field('Kitchen'));
		await save();

		expect(post).toHaveBeenCalledExactlyOnceWith(
			'/accommodations',
			expect.objectContaining({ size: null, bedrooms: null, image: null, images: [] }),
		);
		await waitFor(() => expect(address()).toBe('/my-accommodations'));
	});
});

describe('photos', () => {
	it('change their order, go away and come back to the limit of eight', async () => {
		await openOwn();
		press('Move photo 3 up');
		expect(photoUrls()).toEqual([1, 3, 2, 4, 5].map((n) => `https://a.b/${n}.jpg`));
		press('Move photo 1 down');
		press('Remove photo 5');
		expect(photoUrls()).toEqual([3, 1, 2, 4].map((n) => `https://a.b/${n}.jpg`));
		await waitFor(() => expect(field('Address of photo 4')).toHaveFocus());

		for (let count = 4; count < 8; count++) press('Add a photo');
		expect(photoUrls()).toHaveLength(8);
		expect(screen.queryByRole('button', { name: 'Add a photo' })).not.toBeInTheDocument();
		await save();
		expect(put.mock.calls[0][1]).toMatchObject({
			image: 'https://a.b/3.jpg',
			images: [1, 2, 4].map((n) => `https://a.b/${n}.jpg`),
		});
	});

	it('the buttons at the edges do nothing, and keep the keyboard', async () => {
		await openOwn();
		const up = screen.getByRole('button', { name: 'Move photo 2 up' });
		up.focus();
		fireEvent.click(up);
		expect(up).toHaveAccessibleName('Move photo 1 up');
		expect(up).toHaveFocus();
		expect(up).toHaveAttribute('aria-disabled', 'true');
		const now = photoUrls();
		fireEvent.click(up);
		press('Move photo 5 down');
		expect(photoUrls()).toEqual(now);
	});

	it('without the last photo the keyboard goes to «Add a photo»', async () => {
		get.mockResolvedValue({ data: { ...LISTING, images: [] } });
		await openOwn();
		press('Remove photo 1');
		await waitFor(() => expect(screen.getByRole('button', { name: 'Add a photo' })).toHaveFocus());
	});

	it('the picture follows the address when the field is left', async () => {
		await openOwn();
		const row = field('Address of photo 1').closest('li') as HTMLElement;
		const picture = () => row.querySelector('img')?.getAttribute('src');
		fill('Address of photo 1', 'https://a.b/9.jpg');
		expect(picture()).toBe('https://a.b/1.jpg');
		fireEvent.blur(field('Address of photo 1'));
		await waitFor(() => expect(picture()).toBe('https://a.b/9.jpg'));
		fill('Address of photo 1', 'http://a.b/9.jpg');
		fireEvent.blur(field('Address of photo 1'));
		await waitFor(() => expect(picture()).toBe('/assets/no-image.svg'));
	});

	it('the same photo twice is refused until one of them changes', async () => {
		await openOwn();
		fill('Address of photo 2', LISTING.image);
		await save();
		expect(await screen.findByText('This photo is already in the list')).toBeInTheDocument();
		expect(put).not.toHaveBeenCalled();
		fill('Address of photo 1', 'https://a.b/9.jpg');
		await waitFor(() =>
			expect(screen.queryByText('This photo is already in the list')).not.toBeInTheDocument(),
		);
		await save();
		expect(put).toHaveBeenCalledTimes(1);
	});
});

describe('saving', () => {
	it('another language in the middle changes nothing that was not touched', async () => {
		await openOwn();
		await act(async () => void (await i18n.changeLanguage('uk')));
		fireEvent.change(field('Назва англійською'), { target: { value: 'New house' } });
		await act(async () => press('Зберегти'));
		await act(async () => void (await i18n.changeLanguage('en')));

		expect(put).toHaveBeenCalledExactlyOnceWith('/accommodations/7', {
			...FIELDS,
			name: 'New house',
		});
	});

	it('the error goes away as soon as the form is sent again', async () => {
		put
			.mockRejectedValueOnce(new Error('Network Error'))
			.mockReturnValueOnce(new Promise(() => {}));
		await openOwn();
		await save();
		expect(screen.getByRole('alert')).toBeInTheDocument();
		await save();
		expect(screen.queryByRole('alert')).toBeNull();
	});

	it('an error of the server leaves what is typed, and can be tried again', async () => {
		const { address } = await openOwn();
		fill('Name in English', 'Typed');
		put.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Broken' } } });
		await save();
		expect(await screen.findByText('Broken')).toBeInTheDocument();
		expect(field('Name in English')).toHaveValue('Typed');
		expect(address()).toBe('/form/7');

		await save();
		expect(screen.queryByText('Broken')).not.toBeInTheDocument();
		await waitFor(() => expect(address()).toBe('/list?page=2'));
	});

	it('a second press sends nothing more, and a late answer moves nobody', async () => {
		const { router, address } = await openOwn();
		let answer = () => {};
		put.mockImplementation(
			() =>
				new Promise((resolve) => {
					answer = () => resolve({ data: LISTING });
				}),
		);
		await act(async () => {
			press('Save');
			press('Save');
		});
		expect(screen.getByRole('button', { name: 'Saving...' })).toBeInTheDocument();
		await act(async () => press('Saving...'));
		expect(put).toHaveBeenCalledTimes(1);

		await act(() => router.navigate('/away'));
		await act(async () => answer());
		expect(address()).toBe('/away');
	});
});

it('a listing that does not open can be asked for again, and the heading takes the keyboard', async () => {
	get.mockRejectedValueOnce(new Error('Network Error'));
	open(<EditMyAccommodation />);
	fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
	expect(await screen.findByDisplayValue('Old house')).toBeInTheDocument();
	expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
});

describe('unsaved changes', () => {
	const TITLE = 'Leave without saving?';
	const question = () => screen.queryByRole('dialog', { name: TITLE });
	const closeTab = () => {
		const event = new Event('beforeunload', { cancelable: true });
		window.dispatchEvent(event);
		return event.defaultPrevented;
	};
	const signOut = () =>
		act(async () => {
			const bar = within(screen.getByRole('navigation', { name: 'Main navigation' }));
			fireEvent.click(bar.getByRole('button', { name: 'Sign Out' }));
		});

	it.each<[string, (router: ReturnType<typeof open>['router']) => Promise<void> | void, string]>([
		['a link', () => void fireEvent.click(screen.getByText('Away')), '/away'],
		[
			'«Cancel»',
			() => void fireEvent.click(screen.getByRole('link', { name: 'Cancel' })),
			'/list?page=2',
		],
		['«Back»', (router) => router.navigate(-1), '/before'],
	])('%s asks: «no» stays with what is typed, «yes» goes', async (_, leave, to) => {
		const { router, address } = await openOwn();
		fill('Name in English', 'Typed');
		expect(screen.getByText('There are unsaved changes')).toBeInTheDocument();

		await act(async () => leave(router));
		expect(question()).toBeInTheDocument();
		await answerQuestion('no');
		expect(question()).not.toBeInTheDocument();
		expect(address()).toBe('/form/7');
		expect(field('Name in English')).toHaveValue('Typed');

		await act(async () => leave(router));
		await answerQuestion('yes');
		await waitFor(() => expect(address()).toBe(to));
	});

	it('a saved form waits for a slow list: it is not sent again and asks nothing', async () => {
		open(<EditMyAccommodation />, 'CUSTOMER', '/slow');
		await screen.findByDisplayValue('Old house');
		fill('Name in English', 'Typed');
		await save();
		await act(async () => press('Saving...'));
		expect(put).toHaveBeenCalledTimes(1);
		expect(screen.queryByText('There are unsaved changes')).not.toBeInTheDocument();
		expect(closeTab()).toBe(false);
		await signOut();
		expect(question()).not.toBeInTheDocument();
	});

	it('a point chosen on the map is a change', async () => {
		await openOwn();
		press('A point');
		await waitFor(() => expect(closeTab()).toBe(true));
	});

	it('a new address of the same page is not a way out', async () => {
		const { router, address } = await openOwn();
		fill('Name in English', 'Typed');
		await act(() => router.navigate('/form/7?from=mail'));
		expect(question()).not.toBeInTheDocument();
		expect(address()).toBe('/form/7?from=mail');
	});

	it('nothing asks while nothing is changed, or when a change is taken back', async () => {
		const { address } = await openOwn();
		expect(closeTab()).toBe(false);
		fill('Name in English', 'Typed');
		fireEvent.click(field('Wi-Fi'));
		expect(closeTab()).toBe(true);
		fill('Name in English', 'Old house');
		fireEvent.click(field('Wi-Fi'));
		expect(closeTab()).toBe(false);

		await act(async () => fireEvent.click(screen.getByText('Away')));
		expect(address()).toBe('/away');
	});

	it('«Sign out» asks before the session ends', async () => {
		await openOwn();
		fill('Name in English', 'Typed');
		await signOut();
		expect(question()).toBeInTheDocument();
		await answerQuestion('no');
		expect(post).not.toHaveBeenCalled();
		expect(field('Name in English')).toHaveValue('Typed');

		await signOut();
		await answerQuestion('yes');
		expect(post).toHaveBeenCalledWith('/auth/logout', {});
	});

	it('after «yes» the sign-in opens without a second question', async () => {
		const { address } = await openOwn();
		fill('Name in English', 'Typed');
		await signOut();
		await answerQuestion('yes');
		await waitFor(() => expect(address()).toBe('/login'));
		expect(question()).not.toBeInTheDocument();
	});

	it('a session that has ended by itself stops nobody', async () => {
		const { router, address } = await openOwn();
		fill('Name in English', 'Typed');
		await act(async () => {
			store.dispatch(personLeft());
			// The reload comes before the page has learnt about it
			expect(closeTab()).toBe(false);
		});
		await act(() => router.navigate('/login'));
		expect(question()).not.toBeInTheDocument();
		expect(address()).toBe('/login');
	});

	it('another page signs out without a question', async () => {
		const { router } = await openOwn();
		fill('Name in English', 'Typed');
		await act(async () => void router.navigate('/away'));
		await answerQuestion('yes');
		await signOut();
		expect(question()).not.toBeInTheDocument();
		expect(post).toHaveBeenCalledWith('/auth/logout', {});
	});
});
