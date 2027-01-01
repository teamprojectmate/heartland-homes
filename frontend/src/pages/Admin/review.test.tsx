import { readFileSync } from 'node:fs';
import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import AdminLayout from '../../components/AdminLayout';
import i18n from '../../i18n';
import en from '../../i18n/locales/en/apiErrors.json';
import uk from '../../i18n/locales/uk/apiErrors.json';
import accommodationsReducer from '../../store/slices/accommodationsSlice';
import authReducer from '../../store/slices/authSlice';
import bookingsReducer from '../../store/slices/bookingsSlice';
import { answerQuestion } from '../../test/answerQuestion';
import type { Accommodation } from '../../types';
import AccommodationDetails from '../Accommodations/AccommodationDetails';
import AdminAccommodations from './AdminAccommodations';
import AdminEditAccommodation from './AdminEditAccommodation';
import AdminListing from './AdminListing';
import AdminReview from './AdminReview';

vi.mock('../../components/BaseMap', () => ({ default: () => null }));

const CHANGED = 'The listing has just changed. Look at it again';
type Listing = Omit<Partial<Accommodation>, 'demoKind'> & {
	id: number;
	demoKind?: string | null;
};
type Params = { page?: number; size: number; status?: string };
let saved: Listing[];

const waiting = (length: number): Listing[] =>
	Array.from({ length }, (_, index) => ({
		id: index + 1,
		status: 'REQUIRES_VERIFICATION',
		name: `Listing ${index + 1}`,
		nameUk: `Оселя ${index + 1}`,
		location: 'Podil 1',
		locationUk: 'Поділ 1',
		description: 'A bright flat.',
		descriptionUk: 'Світла квартира.',
		type: 'HOUSE',
		city: 'Kyiv',
		dailyRate: 2600,
		maxGuests: 3,
		amenities: [],
		createdAt: '2026-12-30T10:00:00.000Z',
		updatedAt: '2026-12-30T10:00:00.000Z',
		user: { id: 5, firstName: 'Ann', lastName: 'Lee' },
	}));
const byUrl = (url: string) => saved.find(({ id }) => url.split('/').includes(String(id)));
const refusal = (status: number, message: string) => ({ response: { status, data: { message } } });

beforeEach(() => {
	Element.prototype.scrollIntoView = vi.fn(); // jsdom has no layout
	saved = waiting(2);
	vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
		if (url.endsWith('/booked-dates')) return { data: [] };
		if (url !== '/accommodations/search') return { data: byUrl(url) };
		const { page = 0, size, status } = (config?.params ?? {}) as Params;
		const found = saved.filter((listing) => !status || listing.status === status);
		return {
			data: {
				content: found.slice(page * size, (page + 1) * size),
				totalElements: found.length,
				totalPages: Math.ceil(found.length / size),
			},
		};
	});
	// Like the API: another version is refused, and a saved status is a new version
	vi.spyOn(api, 'patch').mockImplementation(async (url, body) => {
		const { status, updatedAt } = body as Listing;
		const listing = byUrl(url) as Listing;
		if (updatedAt !== listing.updatedAt) throw refusal(409, CHANGED);
		const next = { ...listing, status, updatedAt: `${updatedAt}+` };
		saved = saved.map((old) => (old.id === next.id ? next : old));
		const { user: _, ...answer } = next;
		return { data: answer };
	});
	vi.spyOn(api, 'delete').mockImplementation(async (url) => {
		saved = saved.filter((listing) => listing !== byUrl(url));
		return {};
	});
});
afterEach(async () => {
	vi.restoreAllMocks();
	await i18n.changeLanguage('en');
	window.history.replaceState(null, '', '/');
});

const Address = () => {
	const { pathname, search } = useLocation();
	return <output>{pathname + search}</output>;
};
const open = (address: string, user: object = { cleanRole: 'MANAGER' }) => {
	const router = createMemoryRouter(
		[
			{
				path: '/admin',
				element: (
					<>
						<Address />
						<AdminLayout />
					</>
				),
				children: [
					{ path: 'review', element: <AdminReview /> },
					{ path: 'review/:id', element: <AdminListing /> },
					{ path: 'accommodations', element: <AdminAccommodations /> },
					{ path: 'accommodations/:id', element: <AdminListing /> },
					{ path: 'accommodations/edit/:id', element: <AdminEditAccommodation /> },
				],
			},
			{ path: '/accommodations/:id', element: <AccommodationDetails /> },
		],
		{ initialEntries: [address] },
	);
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
				user: { id: 99, ...user },
			} as unknown as ReturnType<typeof authReducer>,
		},
	});
	render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return router;
};
const address = () => screen.getByText(/^\//, { selector: 'output' }).textContent;
const button = (name: string) => screen.findByRole('button', { name });
const noButton = (name: string) =>
	expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
const press = async (name: string) => fireEvent.click(await button(name));
const badge = (text: string) => screen.findByText(text, { selector: '.badge' });
const tab = () => screen.getByRole('link', { name: /^To review/ }).textContent;
const isBookingShown = () => screen.queryByRole('heading', { name: 'Book' }) !== null;

describe('the list of what waits', () => {
	it('asks for the oldest first and shows the owner, the day and the number', async () => {
		saved = [...waiting(12), { ...waiting(1)[0], id: 50, name: 'Approved', status: 'PERMITTED' }];
		open('/admin/review');
		const row = within((await screen.findByText('Listing 1')).closest('tr') as HTMLElement);
		expect(row.getByText('Ann Lee')).toBeVisible();
		expect(row.getByText(/30\sDec\s2026/)).toBeVisible();
		expect(screen.queryByText('Approved')).not.toBeInTheDocument();
		await waitFor(() => expect(tab()).toBe('To review 12'));
		expect(api.get).toHaveBeenCalledWith('/accommodations/search', {
			params: { page: 0, size: 10, status: 'REQUIRES_VERIFICATION', sort: 'createdAt,asc' },
			signal: expect.any(AbortSignal),
		});
	});

	it('a listing opens under the same tab and leads back to the same page', async () => {
		saved = waiting(12);
		open('/admin/review?page=2');
		await screen.findByText('Listing 12');
		fireEvent.click(screen.getAllByRole('link', { name: 'Review' })[1]);
		await button('Approve');
		expect(address()).toBe('/admin/review/12');
		fireEvent.click(screen.getByRole('link', { name: /Back to list/ }));
		await screen.findByText('Listing 12');
		expect(address()).toBe('/admin/review?page=2');
	});

	it.each(['/admin/review', '/admin/accommodations'])(
		'a copied link to a listing leads back to %s',
		async (list) => {
			open(`${list}/1`);
			expect(await screen.findByRole('link', { name: /Back to list/ })).toHaveAttribute(
				'href',
				list,
			);
		},
	);

	it('the form keeps the list from which the manager came', async () => {
		saved = waiting(12);
		open('/admin/review?page=2');
		await screen.findByText('Listing 12');
		fireEvent.click(screen.getAllByRole('link', { name: 'Review' })[1]);
		fireEvent.click(await screen.findByRole('link', { name: 'Edit' }));
		expect(address()).toBe('/admin/accommodations/edit/12');
		fireEvent.click(await screen.findByRole('link', { name: /Back to list/ }));
		expect(address()).toBe('/admin/review?page=2');
	});

	it('the chosen dates and guests do not lose the list', async () => {
		saved = waiting(12).map((listing) => ({ ...listing, status: 'PERMITTED' }));
		open('/admin/accommodations?page=2');
		fireEvent.click(await screen.findByRole('link', { name: 'Listing 12' }));
		// The form also looks at the address of the browser, which a router in memory does not change
		window.history.replaceState(null, '', '/admin/accommodations/12');
		fireEvent.change(await screen.findByLabelText(/^Guests/), { target: { value: '2' } });
		await waitFor(() => expect(address()).toBe('/admin/accommodations/12?guests=2'));
		fireEvent.click(screen.getByRole('link', { name: /Back to list/ }));
		expect(address()).toBe('/admin/accommodations?page=2');
	});

	it('a late number of the page before is dropped', async () => {
		const answer = vi.mocked(api.get).getMockImplementation();
		const late: (() => void)[] = [];
		vi.mocked(api.get).mockImplementation((url, config) => {
			const isFirstCount = (config?.params as Params | undefined)?.size === 1 && !late.length;
			if (!isFirstCount) return answer?.(url, config) as Promise<unknown>;
			return new Promise((resolve) => {
				late.push(() => resolve({ data: { totalElements: 9 } }));
			});
		});
		const router = open('/admin/accommodations/edit/1');
		await act(() => router.navigate('/admin/review'));
		await waitFor(() => expect(tab()).toBe('To review 2'));
		await act(async () => late[0]());
		expect(tab()).toBe('To review 2');
	});

	it('another page under the tabs counts again', async () => {
		const router = open('/admin/review');
		await waitFor(() => expect(tab()).toBe('To review 2'));
		saved = saved.slice(1);
		await act(() => router.navigate('/admin/accommodations'));
		await waitFor(() => expect(tab()).toBe('To review 1'));
	});

	it('nothing waits: words instead of a table, and no number', async () => {
		saved = [];
		open('/admin/review');
		expect(await screen.findByText('All listings are reviewed')).toBeVisible();
		expect(tab()).toBe('To review');
	});

	it('without an answer there is no number, and the page works', async () => {
		const answer = vi.mocked(api.get).getMockImplementation();
		vi.mocked(api.get).mockImplementation(async (url, config) => {
			if ((config?.params as Params | undefined)?.size === 1) throw refusal(500, 'Refused');
			return answer?.(url, config);
		});
		open('/admin/review');
		await screen.findByText('Listing 1');
		expect(tab()).toBe('To review');
		expect(screen.queryByText('Refused')).not.toBeInTheDocument();
	});

	it('an old number goes away when the next count fails', async () => {
		const router = open('/admin/review');
		await waitFor(() => expect(tab()).toBe('To review 2'));
		const answer = vi.mocked(api.get).getMockImplementation();
		vi.mocked(api.get).mockImplementation(async (url, config) => {
			if ((config?.params as Params | undefined)?.size === 1) throw refusal(500, 'Refused');
			return answer?.(url, config);
		});
		await act(() => router.navigate('/admin/accommodations'));
		await waitFor(() => expect(tab()).toBe('To review'));
	});

	it('a deleted listing is no longer counted', async () => {
		open('/admin/accommodations');
		const row = (await screen.findByText('Listing 1')).closest('tr') as HTMLElement;
		await waitFor(() => expect(tab()).toBe('To review 2'));
		fireEvent.click(within(row).getByRole('button', { name: 'Delete' }));
		await answerQuestion('yes');
		await waitFor(() => expect(tab()).toBe('To review 1'));
	});
});

describe('the page of a listing', () => {
	it('that waits has the decision in place of the booking, and both languages', async () => {
		open('/admin/review/1');
		await button('Approve');
		expect(isBookingShown()).toBe(false);
		expect(await badge('Waiting for review')).toBeVisible();
		expect(screen.getByText(/2,600|2\s600/)).toBeVisible();
		expect(screen.getByText('Up to 3 guests')).toBeVisible();
		for (const text of ['Оселя 1', 'Поділ 1', 'Світла квартира.'])
			expect(screen.getByText(text)).toHaveAttribute('lang', 'uk');

		await act(() => i18n.changeLanguage('uk'));
		for (const text of ['Listing 1', 'Podil 1', 'A bright flat.'])
			expect(screen.getByText(text)).toHaveAttribute('lang', 'en');
	});

	it.each([
		// A visitor of the other language would read a text that the manager has not seen
		['en', { location: '', locationUk: 'Лише тут' }, 'Лише тут', 'uk'],
		['uk', { description: 'Only here', descriptionUk: 'Інше' }, 'Only here', 'en'],
	])('%s: %o is not left unseen', async (lang, change, text, textLang) => {
		await i18n.changeLanguage(lang);
		saved[0] = { ...saved[0], ...change };
		open('/admin/review/1');
		expect(await screen.findByText(text)).toHaveAttribute('lang', textLang);
	});

	it.each(['en', 'uk'])('%s: a text that is on the page already is not repeated', async (lang) => {
		await i18n.changeLanguage(lang);
		saved[0] = { ...saved[0], nameUk: '', locationUk: 'Podil 1', description: null };
		open('/admin/review/1');
		expect(await screen.findAllByText('Світла квартира.')).toHaveLength(1);
		expect(document.querySelector('.details-card [lang]')).not.toBeInTheDocument();
	});

	it('one that cannot be read has one way back', async () => {
		vi.mocked(api.get).mockRejectedValue(refusal(500, 'Refused'));
		open('/admin/review/1');
		await screen.findByText('Refused');
		expect(screen.getAllByRole('link', { name: /back/i })).toHaveLength(1);
	});

	it('the approval sends the version on the screen, then the page can be booked', async () => {
		open('/admin/review/1');
		const approve = await button('Approve');
		await waitFor(() => expect(tab()).toBe('To review 2'));
		approve.focus();
		fireEvent.click(approve);
		expect(await badge('Approved')).toBeVisible();
		expect(api.patch).toHaveBeenCalledExactlyOnceWith('/accommodations/1/status', {
			status: 'PERMITTED',
			updatedAt: '2026-12-30T10:00:00.000Z',
		});
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(isBookingShown()).toBe(true);
		expect(screen.queryByText('Світла квартира.')).not.toBeInTheDocument();
		await waitFor(() => expect(tab()).toBe('To review 1'));
		const heading = screen.getByRole('heading', { name: 'Listing 1' });
		expect(heading).toHaveFocus();
		// On a phone it is far above the button, and the new status is under it
		expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toContain(heading);
		expect((await badge('Approved')).closest('[role=status]')).not.toBeNull();

		// The next decision knows the version that has just been saved
		await press('Reject this listing');
		await answerQuestion('yes');
		expect(await badge('Rejected')).toBeVisible();
	});

	it.each(['yes', 'no'] as const)('«Reject» asks first: %s', async (answer) => {
		open('/admin/review/1');
		await press('Reject');
		expect(api.patch).not.toHaveBeenCalled();
		expect(await answerQuestion(answer)).toContain('Listing 1');
		if (answer === 'no') {
			expect(api.patch).not.toHaveBeenCalled();
			expect(await badge('Waiting for review')).toBeVisible();
			return;
		}
		expect(await badge('Rejected')).toBeVisible();
		expect(screen.getByText(/^This listing is rejected/)).toBeVisible();
		// A rejected one can only be approved
		await button('Approve');
		noButton('Reject');
		expect(isBookingShown()).toBe(false);
	});

	it('changed by the owner meanwhile: nothing is saved and the new text is shown', async () => {
		open('/admin/review/1');
		const approve = await button('Approve');
		approve.focus();
		saved[0] = { ...saved[0], description: 'New words.', updatedAt: '2027-01-01T10:00:00.000Z' };
		let finish = () => {};
		vi.mocked(api.get).mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = () => resolve({ data: saved[0] });
				}),
		);
		fireEvent.click(approve);
		// The old text leaves the screen together with its buttons
		await waitFor(() => noButton('Approve'));
		await act(async () => finish());
		expect(screen.getByText('New words.')).toBeVisible();
		expect(screen.getByRole('alert')).toHaveTextContent(`${CHANGED}.`);
		expect(screen.queryByText('A bright flat.')).not.toBeInTheDocument();
		expect(saved[0].status).toBe('REQUIRES_VERIFICATION');
		await waitFor(() => expect(screen.getByRole('heading', { name: 'Listing 1' })).toHaveFocus());

		// The second click of a double one would approve what nobody has read
		expect(await button('Approve')).toBeDisabled();
		expect(await button('Reject')).toBeDisabled();
		await press('Approve');
		expect(api.patch).toHaveBeenCalledTimes(1);
		await waitFor(() => expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled(), {
			timeout: 2000,
		});

		const notice = screen.getByRole('alert');
		// It is brought to the eyes: the buttons can be far below it
		const places = vi.mocked(Element.prototype.scrollIntoView).mock.contexts as Element[];
		expect(places.some((place) => place.nextElementSibling === notice)).toBe(true);
		vi.mocked(api.patch).mockRejectedValueOnce(refusal(500, 'Refused'));
		await press('Approve');
		// Nothing moves under the pointer before the answer, and then the notice is a new one
		expect(notice).toBeInTheDocument();
		await screen.findByText('Refused');
		expect(notice).not.toBeInTheDocument();

		await press('Approve');
		expect(await badge('Approved')).toBeVisible();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('another refusal is named, the listing stays and can be decided again', async () => {
		vi.mocked(api.patch).mockRejectedValueOnce(refusal(500, 'Refused'));
		const router = open('/admin/review/1');
		await press('Approve');
		expect(await screen.findByRole('alert')).toHaveTextContent('Refused');
		const reads = vi.mocked(api.get).mock.calls.filter(([url]) => url === '/accommodations/1');
		expect(reads).toHaveLength(1);
		expect(await button('Approve')).toBeEnabled();

		await act(() => router.navigate('/admin/review/2'));
		await screen.findByText('Listing 2');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('deleted meanwhile: its buttons go away', async () => {
		open('/admin/review/1');
		const approve = await button('Approve');
		vi.mocked(api.patch).mockRejectedValue(refusal(404, 'Accommodation not found'));
		vi.mocked(api.get).mockRejectedValue(refusal(404, 'Accommodation not found'));
		fireEvent.click(approve);
		await button('Try again');
		for (const name of ['Approve', 'Reject']) noButton(name);
	});

	it('an approved one is not rejected twice', async () => {
		saved[0] = { ...saved[0], status: 'PERMITTED' };
		open('/admin/accommodations/1');
		vi.mocked(api.patch).mockReturnValue(new Promise(() => {}));
		await press('Reject this listing');
		await answerQuestion('yes');
		expect(await button('Reject this listing')).toBeDisabled();
	});

	it('an answer about one listing changes nothing on the page of another', async () => {
		const router = open('/admin/review/1');
		let finish = () => {};
		vi.mocked(api.patch).mockReturnValue(
			new Promise((resolve) => {
				finish = () => resolve({ data: { ...saved[0], status: 'PERMITTED' } });
			}),
		);
		await press('Approve');
		expect(await button('Approve')).toBeDisabled();
		expect(await button('Reject')).toBeDisabled();
		await act(() => router.navigate('/admin/review/2'));
		await screen.findByText('Listing 2');
		await act(async () => finish());
		expect(await badge('Waiting for review')).toBeVisible();
	});

	it('a late refusal about one listing does not touch the page of another', async () => {
		const router = open('/admin/review/1');
		let refuse = () => {};
		vi.mocked(api.patch).mockReturnValue(
			new Promise((_, reject) => {
				refuse = () => reject(refusal(409, CHANGED));
			}),
		);
		await press('Approve');
		await act(() => router.navigate('/admin/review/2'));
		await screen.findByText('Listing 2');
		vi.mocked(api.get).mockClear();
		await act(async () => refuse());

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(await button('Approve')).toBeEnabled();
		expect(await button('Reject')).toBeEnabled();
		expect(api.get).not.toHaveBeenCalled();
		expect(screen.getByText('Listing 2')).toBeVisible();
	});

	it('the address of the site has the same decision for a manager', async () => {
		open('/accommodations/1');
		await press('Approve');
		expect(await badge('Approved')).toBeVisible();
	});

	it.each([
		['REQUIRES_VERIFICATION', { cleanRole: 'CUSTOMER', id: 5 }],
		['PERMITTED', { cleanRole: 'CUSTOMER', id: 5 }],
		['PERMITTED', { cleanRole: 'CUSTOMER', isDemo: true }],
	])('%s: an owner or a guest has the booking and no decision', async (status, user) => {
		saved[0] = { ...saved[0], status: status as Accommodation['status'] };
		open('/accommodations/1', user);
		await screen.findByRole('heading', { name: 'Book' });
		for (const name of ['Approve', 'Reject', 'Reject this listing']) noButton(name);
		expect(document.querySelector('.badge-status')).not.toBeInTheDocument();
		expect(screen.queryByText('Світла квартира.')).not.toBeInTheDocument();
	});
});

describe('the demo manager', () => {
	const DEMO = { cleanRole: 'MANAGER', isDemo: true };

	it('decides about the practice listing and cannot edit it', async () => {
		saved[0].demoKind = 'PRACTICE';
		open('/admin/review/1', DEMO);
		await press('Approve');
		expect(await badge('Approved')).toBeVisible();
		await button('Reject this listing');
		expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
	});

	it.each([
		['REQUIRES_VERIFICATION', null],
		['REJECTED', 'SEED'],
		['PERMITTED', 'SEED'],
		['PERMITTED', null],
	])('a listing %s of kind %s has no buttons', async (status, demoKind) => {
		saved[0] = { ...saved[0], status: status as Accommodation['status'], demoKind };
		open('/admin/review/1', DEMO);
		await screen.findByRole('heading', { name: 'Listing 1' });
		for (const name of ['Approve', 'Reject', 'Reject this listing']) noButton(name);
		expect(screen.queryByText(/The demo manager can approve or reject only/) !== null).toBe(
			status !== 'PERMITTED',
		);
	});
});

it('the refusal of the API has its words in both languages', () => {
	const source = readFileSync('../backend-nest/src/accommodations/listing-messages.ts', 'utf8');
	const message = /LISTING_CHANGED = '([^']+)'/.exec(source)?.[1] ?? '';
	expect(message).toBe(CHANGED);
	expect(en.apiErrors).toHaveProperty([message]);
	expect(uk.apiErrors).toHaveProperty([message], expect.stringMatching(/[а-яіїєґ]/i));
});
