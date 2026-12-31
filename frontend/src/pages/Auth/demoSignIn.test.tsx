import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import i18n from '../../i18n';
import { setUser } from '../../store/slices/authSlice';
import { store } from '../../store/store';
import Login from './Login';

const get = vi.spyOn(api, 'get');
const post = vi.spyOn(api, 'post');

const TEXTS = {
	en: {
		CUSTOMER: 'Try as guest',
		MANAGER: 'Try as manager',
		failed: 'Could not open the demo. Please try again in a minute.',
		noInternet: 'No internet connection. Check your network and try again.',
	},
	uk: {
		CUSTOMER: 'Спробувати як гість',
		MANAGER: 'Спробувати як менеджер',
		failed: 'Не вдалося відкрити демо. Спробуйте ще раз за хвилину.',
		noInternet: "Немає з'єднання з інтернетом. Перевірте мережу й спробуйте ще раз.",
	},
} as const;

const USER = { id: 1, role: 'MANAGER', isDemo: true };

const open = (from?: object) => {
	const router = createMemoryRouter(
		[
			{ path: '/login', element: <Login /> },
			{ path: '*', element: <p>Another page</p> },
		],
		{ initialEntries: [{ pathname: '/login', state: from && { from } }] },
	);
	render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return () => router.state.location.pathname;
};
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const refusal = (status: number) => {
	const config = {} as InternalAxiosRequestConfig;
	const response = { status, data: { message: 'Raw text of the server' }, config } as AxiosResponse;
	return new AxiosError('failed', 'ERR', config, null, response);
};

beforeEach(async () => {
	await i18n.changeLanguage('en');
	localStorage.clear();
	store.dispatch(setUser(null));
	get.mockReset();
	post.mockReset().mockResolvedValue({ data: { token: 'token', user: USER } });
});

describe.each(['en', 'uk'] as const)('one-click demo, %s', (language) => {
	const texts = TEXTS[language];

	beforeEach(async () => {
		await i18n.changeLanguage(language);
	});

	it.each(['CUSTOMER', 'MANAGER'] as const)('signs in as %s, no password sent', async (role) => {
		const addressNow = open();
		press(texts[role]);

		await waitFor(() => expect(addressNow()).toBe('/'));
		expect(post.mock.calls).toEqual([['/auth/demo', { role }]]);
		expect(get).not.toHaveBeenCalled();
		expect(store.getState().auth.user).toMatchObject({ isDemo: true, cleanRole: 'MANAGER' });
	});

	it.each([404, 429, 500])('explains a failure (%i) and lets try again', async (status) => {
		post.mockRejectedValueOnce(refusal(status));
		const addressNow = open();
		press(texts.MANAGER);

		expect(await screen.findByText(texts.failed)).toBeInTheDocument();
		expect(localStorage.getItem('session')).toBeNull();

		press(texts.MANAGER);
		await waitFor(() => expect(addressNow()).toBe('/'));
	});

	it('says when there is no internet', async () => {
		post.mockRejectedValueOnce(new AxiosError('offline', 'ERR_OFFLINE'));
		open();
		press(texts.CUSTOMER);

		expect(await screen.findByText(texts.noInternet)).toBeInTheDocument();
	});
});

it('returns to the page that asked to sign in', async () => {
	const addressNow = open({ pathname: '/accommodations/7' });
	press(TEXTS.en.CUSTOMER);
	await waitFor(() => expect(addressNow()).toBe('/accommodations/7'));
});

it('a second click while the first one is on its way does nothing', async () => {
	let answer = (_: unknown) => {};
	post.mockReturnValueOnce(
		new Promise((resolve) => {
			answer = resolve;
		}),
	);
	const addressNow = open();
	press(TEXTS.en.MANAGER);

	for (const button of screen.getAllByRole('button')) {
		expect(button).toBeDisabled();
	}
	press(TEXTS.en.CUSTOMER);
	answer({ data: { token: 'token', user: USER } });
	await waitFor(() => expect(addressNow()).toBe('/'));
	expect(post).toHaveBeenCalledTimes(1);
});

describe('while the old API still answers without the person', () => {
	beforeEach(() => {
		post.mockResolvedValue({ data: { token: 'token', refreshToken: 'refresh' } });
	});

	it('asks for the profile with the new token', async () => {
		get.mockResolvedValue({ data: USER });
		const addressNow = open();
		press(TEXTS.en.MANAGER);

		await waitFor(() => expect(addressNow()).toBe('/'));
		expect(get.mock.calls).toEqual([['/users/me', { headers: { Authorization: 'Bearer token' } }]]);
	});

	it('a failed profile does not leave half a session', async () => {
		get.mockRejectedValue(refusal(500));
		open();
		press(TEXTS.en.MANAGER);

		expect(await screen.findByText(TEXTS.en.failed)).toBeInTheDocument();
		expect(localStorage.getItem('session')).toBeNull();
		expect(store.getState().auth.session).toBe('guest');
	});
});
