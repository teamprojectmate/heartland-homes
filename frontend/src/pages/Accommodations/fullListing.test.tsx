import { readFileSync } from 'node:fs';
import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import * as isMobile from '../../hooks/useIsMobile';
import i18n from '../../i18n';
import accommodationsReducer from '../../store/slices/accommodationsSlice';
import authReducer from '../../store/slices/authSlice';
import bookingsReducer from '../../store/slices/bookingsSlice';
import { NO_IMAGE } from '../../utils/getSafeImageUrl';
import AdminAccommodations from '../Admin/AdminAccommodations';
import AccommodationDetails from './AccommodationDetails';
import { getPhotoAuthor } from './photoAuthors';

vi.mock('../../components/BaseMap', () => ({ default: () => null }));

const read = (file: string) => readFileSync(`../backend-nest/${file}`, 'utf8');
const addressesOf = (text: string) => [...text.matchAll(/'(https:[^']+)'/g)].map(([, url]) => url);
const seedPhotos = [
	...addressesOf(read('prisma/seed-photos-and-texts.ts')),
	...addressesOf(read('src/demo/practice-rows.ts').split('images: [')[1]),
];
const COVER = 'https://example.com/cover.jpg';
const [FIRST, SECOND] = seedPhotos;
const LISTING = {
	id: 1,
	name: 'Test Hotel',
	nameUk: 'Тестовий готель',
	type: 'HOTEL',
	status: 'REQUIRES_VERIFICATION',
	city: 'Kyiv',
	amenities: ['Shared Kitchen', 'Shelter', 'Generator'],
	dailyRate: 1000,
	image: COVER as string | null,
	images: [FIRST, SECOND] as string[] | undefined,
	description: 'A quiet room.' as string | null,
	descriptionUk: 'Тиха кімната.' as string | null,
};
let listing: Omit<typeof LISTING, 'id'>;

beforeEach(async () => {
	listing = LISTING;
	await i18n.changeLanguage('en');
	vi.spyOn(api, 'get').mockImplementation(async (url) => {
		const id = Number(/\/accommodations\/(\d+)$/.exec(url)?.[1]);
		if (id) return { data: { ...listing, id, name: id === 1 ? listing.name : `Hotel ${id}` } };
		// The booked days of the listing
		if (/\d/.test(url)) return { data: [] };
		const content = [
			{ ...LISTING, demoKind: null },
			{ ...LISTING, id: 25, name: 'Practice', demoKind: 'PRACTICE' },
		];
		return { data: { content, page: 0, size: 10, totalElements: 2, totalPages: 1 } };
	});
});

afterEach(() => {
	vi.restoreAllMocks();
});

const open = async (address = '/accommodations/1', isDemo = false) => {
	const store = configureStore({
		reducer: {
			auth: authReducer,
			accommodations: accommodationsReducer,
			bookings: bookingsReducer,
		},
		preloadedState: {
			auth: {
				...authReducer(undefined, { type: 'init' }),
				session: 'signedIn' as const,
				user: { id: 1, cleanRole: 'MANAGER', isDemo },
			},
		},
	});
	render(
		<Provider store={store}>
			<MemoryRouter initialEntries={[address]}>
				<Link to="/accommodations/2">another listing</Link>
				<Routes>
					<Route path="/admin/accommodations" element={<AdminAccommodations />} />
					<Route path="/accommodations/:id" element={<AccommodationDetails />} />
				</Routes>
			</MemoryRouter>
		</Provider>,
	);
	if (address.startsWith('/accommodations'))
		await screen.findByText(/Accommodation Details|Деталі помешкання/);
};
const photos = () => screen.getAllByRole('img', { name: /photo \d of \d/ });
/** Swiper moves the slides of an endless gallery, so they are put in order by their names. */
const addresses = () =>
	photos()
		.sort((a, b) => (a.getAttribute('alt') ?? '').localeCompare(b.getAttribute('alt') ?? ''))
		.map((photo) => photo.getAttribute('src'));
const authorLine = () => document.querySelector('.photo-author');

describe('Photos of a listing', () => {
	it('the cover first, then the others, the same address once, at most 8', async () => {
		const more = seedPhotos.slice(0, 7);
		listing = { ...LISTING, images: [COVER, ...more, FIRST, seedPhotos[7]] };
		await open();
		expect(screen.getAllByRole('button', { name: /^Go to photo/ })).toHaveLength(8);

		const shown = [authorLine()?.textContent];
		for (const _ of more) {
			await userEvent.click(screen.getByRole('button', { name: 'Next photo' }));
			shown.push(authorLine()?.textContent);
		}
		expect(addresses()).toEqual([COVER, ...more]);
		expect(shown).toEqual([
			'',
			...more.map((photo) => `Photo: ${getPhotoAuthor(photo)?.name} / Unsplash`),
		]);
	});

	it.each([
		['only a cover', { images: [] }],
		['an old answer without the field', { images: undefined }],
		['no cover and one photo', { image: null, images: [COVER] }],
	])('%s: one photo without arrows', async (_, change) => {
		listing = { ...LISTING, ...change };
		await open();

		expect(screen.getByRole('img', { name: 'Test Hotel' })).toHaveAttribute('src', COVER);
		expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument();
		expect(authorLine()).not.toBeInTheDocument();
	});

	it('one photo of Unsplash without a cover has its author', async () => {
		listing = { ...LISTING, image: null, images: [FIRST] };
		await open();

		expect(authorLine()).toHaveTextContent(`Photo: ${getPhotoAuthor(FIRST)?.name} / Unsplash`);
	});

	it('Space on an arrow changes the photo and does not scroll the page', async () => {
		await open();
		const next = screen.getByRole('button', { name: 'Next photo' });

		// `false`: the browser does not do its own action
		expect(fireEvent.keyDown(next, { key: ' ', keyCode: 32 })).toBe(false);
		expect(authorLine()).toHaveTextContent(getPhotoAuthor(FIRST)?.name ?? 'no author');
		const dot = screen.getByRole('button', { name: 'Go to photo 3' });
		expect(fireEvent.keyDown(dot, { key: ' ', keyCode: 32 })).toBe(false);
		expect(authorLine()).toHaveTextContent(getPhotoAuthor(SECOND)?.name ?? 'no author');
		// Tab still leaves the arrow
		expect(fireEvent.keyDown(next, { key: 'Tab', keyCode: 9 })).toBe(true);
	});

	it('nothing is read aloud in English on the Ukrainian site', async () => {
		listing = { ...LISTING, images: [FIRST] };
		await i18n.changeLanguage('uk');
		await open();
		const said = new Set<string | null | undefined>();
		for (const name of ['Наступне фото', 'Попереднє фото', 'Попереднє фото', 'Наступне фото']) {
			fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter', keyCode: 13 });
			said.add(document.querySelector('.swiper-notification')?.textContent);
		}

		expect([...said].sort()).toEqual(['Наступне фото', 'Попереднє фото']);
	});

	it('no photo at all: the placeholder', async () => {
		listing = { ...LISTING, image: null, images: [] };
		await open();

		expect(screen.getByRole('img', { name: 'No photo' })).toHaveAttribute('src', NO_IMAGE);
	});

	it('a photo that does not load gives its place to the placeholder, the others stay', async () => {
		await open();
		fireEvent.error(screen.getByRole('img', { name: 'Test Hotel, photo 2 of 3' }));

		expect(addresses()).toEqual([COVER, NO_IMAGE, SECOND]);
	});

	it('only the photos near the open one are loaded, and the seen ones stay', async () => {
		const more = seedPhotos.slice(0, 5);
		listing = { ...LISTING, images: more };
		await open();
		expect(addresses()).toEqual([COVER, more[0], more[4]]);

		await userEvent.click(screen.getByRole('button', { name: 'Next photo' }));
		expect(addresses()).toEqual([COVER, more[0], more[1], more[4]]);
	});

	it('the arrows and dots have names in the language of the site and work from the keyboard', async () => {
		await open();
		const next = screen.getByRole('button', { name: 'Next photo' });
		expect(next).toHaveAttribute('tabindex', '0');
		// Only the open photo is read aloud, and only after a change
		expect(document.querySelector('.swiper-wrapper')).not.toHaveAttribute('aria-live');
		expect(document.querySelector('.photo-place')).toBeEmptyDOMElement();
		// Swiper reads the old `keyCode`, which `userEvent` does not send
		fireEvent.keyDown(next, { key: 'Enter', keyCode: 13 });
		expect(screen.getByText('Test Hotel, photo 2 of 3')).toHaveAttribute('aria-live', 'polite');
		expect(authorLine()).toHaveTextContent(getPhotoAuthor(FIRST)?.name ?? 'no author');

		await act(() => i18n.changeLanguage('uk'));

		expect(screen.getByRole('button', { name: 'Наступне фото' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Попереднє фото' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Перейти до фото 3' })).toBeInTheDocument();
		// The visitor stays at the same photo
		expect(document.querySelector('.swiper-slide-active img')).toHaveAttribute('src', FIRST);
		expect(authorLine()).toHaveTextContent(`Фото: ${getPhotoAuthor(FIRST)?.name} / Unsplash`);
	});
});

describe('The author of a photo', () => {
	it('changes with the photo; the cover has none', async () => {
		await open();
		expect(authorLine()).toBeEmptyDOMElement();

		for (const photo of [FIRST, SECOND]) {
			await userEvent.click(screen.getByRole('button', { name: 'Next photo' }));
			const author = getPhotoAuthor(photo);
			expect(authorLine()).toHaveTextContent(`Photo: ${author?.name} / Unsplash`);
			expect(screen.getByRole('link', { name: author?.name })).toHaveAttribute(
				'href',
				author?.link,
			);
			expect(screen.getByRole('link', { name: 'Unsplash' })).toHaveAttribute(
				'href',
				'https://unsplash.com/?utm_source=photo_picker&utm_medium=referral',
			);
		}
	});

	it('another listing begins from its cover', async () => {
		await open();
		await userEvent.click(screen.getByRole('button', { name: 'Next photo' }));
		await userEvent.click(screen.getByRole('link', { name: 'another listing' }));

		await screen.findByText('Hotel 2');
		expect(authorLine()).toBeEmptyDOMElement();
	});

	it('is known for each of the 96 photos of the demo and for no cover', () => {
		expect(seedPhotos).toHaveLength(96);
		for (const photo of seedPhotos) {
			expect(getPhotoAuthor(photo), photo).toEqual({
				name: expect.stringMatching(/\S/),
				link: expect.stringMatching(
					/^https:\/\/unsplash\.com\/@[\w-]+\?utm_source=photo_picker&utm_medium=referral$/,
				),
			});
		}
		const covers = [
			...addressesOf(read('prisma/seed-listings.ts')),
			...addressesOf(read('src/demo/practice-rows.ts').split('images: [')[0]),
		];
		expect(covers).toHaveLength(24);
		expect(covers.filter(getPhotoAuthor)).toEqual([]);
	});

	it.each(['', 'constructor', 'https://images.unsplash.com/photo-constructor?w=800'])(
		'an odd address «%s» has none',
		(address) => {
			expect(getPhotoAuthor(address)).toBeUndefined();
		},
	);
});

describe('The description of a listing', () => {
	it.each([
		['en', 'A quiet room.', 'Тиха кімната.', 'A quiet room.'],
		['uk', 'A quiet room.', 'Тиха кімната.', 'Тиха кімната.'],
		['en', null, 'Тиха кімната.', 'Тиха кімната.'],
		['uk', 'A quiet room.', '', 'A quiet room.'],
	])('%s, «%s» and «%s»: «%s»', async (lang, description, descriptionUk, shown) => {
		listing = { ...LISTING, description, descriptionUk };
		await open();
		await act(() => i18n.changeLanguage(lang));

		expect(screen.getByText(shown)).toBeInTheDocument();
	});

	it.each([null, ''])('both are «%s»: no heading', async (empty) => {
		listing = { ...LISTING, description: empty, descriptionUk: empty };
		await open();

		expect(screen.queryByRole('heading', { name: 'Description' })).not.toBeInTheDocument();
	});

	it('HTML is shown as letters', async () => {
		const text = '<img src=x onerror=alert(1)><b>bold</b>';
		listing = { ...LISTING, description: text };
		await open();

		expect(screen.getByText(text)).toBeInTheDocument();
		expect(document.querySelector('img[src="x"]')).not.toBeInTheDocument();
	});
});

it('amenities have their own names: a shared kitchen is not a kitchen', async () => {
	await open();
	for (const name of ['Shared Kitchen', 'Shelter', 'Generator']) {
		expect(screen.getByText(name)).toBeInTheDocument();
	}

	await act(() => i18n.changeLanguage('uk'));
	for (const name of ['Спільна кухня', 'Укриття', 'Генератор']) {
		expect(screen.getByText(name)).toBeInTheDocument();
	}
});

describe('A manager before approving', () => {
	const rowsOf = (mobile: boolean) =>
		mobile
			? [...document.querySelectorAll<HTMLElement>('.admin-accommodation-card')]
			: screen.getAllByRole('row').slice(1);

	it.each([
		['phone', true],
		['desktop', false],
	])('%s: from the list to the text and all photos of the listing', async (_, mobile) => {
		vi.spyOn(isMobile, 'useIsMobile').mockReturnValue(mobile);
		await open('/admin/accommodations');
		const [link] = await screen.findAllByRole('link', { name: 'Details' });
		await userEvent.click(link);

		expect(await screen.findByText('A quiet room.')).toBeInTheDocument();
		expect(addresses()).toEqual([COVER, FIRST, SECOND]);
	});

	it.each([
		['phone', true],
		['desktop', false],
	])('%s: the demo manager has the link where there is no «Edit»', async (_, mobile) => {
		vi.spyOn(isMobile, 'useIsMobile').mockReturnValue(mobile);
		await open('/admin/accommodations', true);
		await screen.findAllByRole('link', { name: 'Details' });

		const rows = rowsOf(mobile);
		expect(rows).toHaveLength(2);
		for (const [index, row] of rows.entries()) {
			expect(within(row).getByRole('link', { name: 'Details' })).toHaveAttribute(
				'href',
				`/accommodations/${[1, 25][index]}`,
			);
			expect(within(row).queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
			expect(within(row).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
		}
	});
});
