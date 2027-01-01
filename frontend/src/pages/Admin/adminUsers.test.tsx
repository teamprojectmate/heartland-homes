import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import * as isMobile from '../../hooks/useIsMobile';
import '../../i18n';
import authReducer from '../../store/slices/authSlice';
import userReducer, { fetchProfile } from '../../store/slices/userSlice';
import { answerQuestion } from '../../test/answerQuestion';
import AdminUsers from './AdminUsers';

const PAGE_SIZE = 10;
type Person = { id: number; firstName: string };
let people: Person[];
let asOldApi: boolean;

const peopleOf = (length: number): Person[] =>
	Array.from({ length }, (_, index) => ({ id: index + 2, firstName: `Person ${index + 1}` }));

beforeEach(() => {
	asOldApi = false;
	people = peopleOf(11);
	vi.spyOn(isMobile, 'useIsMobile').mockReturnValue(false);
	// jsdom has no layout
	Element.prototype.scrollIntoView = vi.fn();
	vi.spyOn(api, 'get').mockImplementation(async (_url, config) => {
		if (asOldApi) return { data: people };
		const { page, size } = (config?.params ?? {}) as { page: number; size: number };
		return {
			data: {
				content: people.slice(page * size, (page + 1) * size),
				page,
				size,
				totalElements: people.length,
				totalPages: Math.ceil(people.length / size),
			},
		};
	});
	vi.spyOn(api, 'delete').mockImplementation(async (url) => {
		people = people.filter(({ id }) => url !== `/users/${id}`);
		return {};
	});
});

afterEach(() => {
	vi.restoreAllMocks();
});

const open = () => {
	const store = configureStore({
		reducer: { auth: authReducer, user: userReducer },
		preloadedState: {
			auth: {
				...authReducer(undefined, { type: 'init' }),
				session: 'signedIn' as const,
				user: { id: 1, cleanRole: 'MANAGER' },
			},
		},
	});
	const page = render(
		<Provider store={store}>
			<MemoryRouter>
				<AdminUsers />
			</MemoryRouter>
		</Provider>,
	);
	return { store, ...page };
};

const remove = async (name: string) => {
	const row = (await screen.findByText(name)).closest('tr') as HTMLElement;
	fireEvent.click(within(row).getByRole('button'));
	return answerQuestion('yes');
};

it('shows people in pages', async () => {
	open();
	expect(await screen.findByText('Person 10')).toBeInTheDocument();
	expect(screen.queryByText('Person 11')).not.toBeInTheDocument();
	expect(api.get).toHaveBeenLastCalledWith('/users', { params: { page: 0, size: PAGE_SIZE } });

	fireEvent.click(screen.getByRole('button', { name: 'Next' }));

	expect(await screen.findByText('Person 11')).toBeInTheDocument();
	expect(screen.queryByText('Person 10')).not.toBeInTheDocument();
});

it('fills the place of a deleted person from the next page', async () => {
	open();
	await remove('Person 1');

	expect(await screen.findByText('Person 11')).toBeInTheDocument();
	expect(screen.queryByText('Person 1')).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
});

it('goes one page back when the last person of the last page is deleted', async () => {
	open();
	fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
	await remove('Person 11');

	expect(await screen.findByText('Person 10')).toBeInTheDocument();
});

it('a slow delete does not bring back the page that was left', async () => {
	let answer = () => {};
	vi.mocked(api.delete).mockImplementation(
		() =>
			new Promise((resolve) => {
				answer = () => resolve({});
			}),
	);
	open();
	await remove('Person 1');
	fireEvent.click(screen.getByRole('button', { name: 'Next' }));
	await screen.findByText('Person 11');

	answer();

	await waitFor(() => expect(api.get).toHaveBeenCalledTimes(3));
	expect(await screen.findByText('Person 11')).toBeInTheDocument();
	expect(api.get).toHaveBeenLastCalledWith('/users', { params: { page: 1, size: PAGE_SIZE } });
});

it.each([
	['table', false],
	['cards', true],
])('keeps the people and the heading while the next page is loading: %s', async (_, isPhone) => {
	vi.mocked(isMobile.useIsMobile).mockReturnValue(isPhone);
	// Three pages: on the second one only the loading can disable «Next»
	people = peopleOf(21);
	open();
	const next = await screen.findByRole('button', { name: 'Next' });
	let answer = (_page: unknown) => {};
	vi.mocked(api.get).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				answer = resolve;
			}),
	);
	fireEvent.click(next);

	const heading = screen.getByRole('heading', { level: 1 });
	expect(heading).toHaveFocus();
	expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toEqual([heading]);
	expect(screen.getByText(/^Person 1( |$)/)).toBeInTheDocument();
	for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();

	answer({ data: { content: people.slice(PAGE_SIZE, 2 * PAGE_SIZE), totalPages: 3 } });

	expect(await screen.findByText(/^Person 11/)).toBeInTheDocument();
	for (const button of screen.getAllByRole('button')) expect(button).toBeEnabled();
});

it('opens the last page that is left when the people of the next one are gone', async () => {
	open();
	const next = await screen.findByRole('button', { name: 'Next' });
	people = people.slice(0, PAGE_SIZE);
	fireEvent.click(next);

	await waitFor(() =>
		expect(api.get).toHaveBeenLastCalledWith('/users', { params: { page: 0, size: PAGE_SIZE } }),
	);
	expect(await screen.findByText('Person 10')).toBeInTheDocument();
	expect(screen.queryByText('No data available')).not.toBeInTheDocument();
});

it('two people deleted at once leave the page that is left', async () => {
	people.push({ id: 100, firstName: 'Person 12' });
	open();
	fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
	await remove('Person 11');
	await remove('Person 12');

	expect(await screen.findByText('Person 10')).toBeInTheDocument();
});

it('asks for the same page again after a failed load', async () => {
	open();
	const next = await screen.findByRole('button', { name: 'Next' });
	vi.mocked(api.get).mockRejectedValueOnce(new Error('No answer'));
	fireEvent.click(next);
	fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

	expect(await screen.findByText('Person 11')).toBeInTheDocument();
});

it('the answer about the profile does not change the list', async () => {
	const { store } = open();
	await screen.findByText('Person 1');

	act(() => {
		store.dispatch(fetchProfile.rejected(null, 'late', undefined, 'Failed to load profile'));
	});
	expect(screen.getByText('Person 1')).toBeInTheDocument();
	act(() => {
		store.dispatch(fetchProfile.pending('late', undefined));
	});
	expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
});

it('says that there is nobody', async () => {
	people = [];
	open();

	expect(await screen.findByText('No data available')).toBeInTheDocument();
	expect(api.get).toHaveBeenCalledTimes(1);
});

it('people do not stay in the store when the page is closed, also with a late answer', async () => {
	const { store, unmount } = open();
	await screen.findByText('Person 1');
	let answer = (_page: unknown) => {};
	vi.mocked(api.get).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				answer = resolve;
			}),
	);
	fireEvent.click(screen.getByRole('button', { name: 'Next' }));
	unmount();
	expect(store.getState().user).toMatchObject({ items: [], totalPages: 0, usersLoading: false });

	answer({ data: { content: people, totalPages: 2 } });
	await new Promise((resolve) => setTimeout(resolve));

	expect(store.getState().user.items).toEqual([]);
});

it('keeps the list when a person cannot be deleted', async () => {
	vi.mocked(api.delete).mockRejectedValue({
		response: { data: { message: 'User has bookings with payments' } },
	});
	open();
	await remove('Person 1');

	expect(
		await screen.findByText('This user cannot be deleted: they have bookings with payments'),
	).toBeInTheDocument();
	expect(screen.getByText('Person 1')).toBeInTheDocument();
});

it('shows everybody while the old API is still running', async () => {
	asOldApi = true;
	open();

	expect(await screen.findByText('Person 11')).toBeInTheDocument();
	await waitFor(() =>
		expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument(),
	);
});
