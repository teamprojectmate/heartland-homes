import './i18n';
import { act, render, screen, waitFor } from '@testing-library/react';
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./routes/AppRoutes', async () => {
	const { useAppSelector } = await import('./store/hooks');
	return {
		default: () => {
			const { isLoading, isAuthenticated } = useAppSelector((state) => state.auth);
			if (isLoading) return <p>checking</p>;
			return <p>{isAuthenticated ? 'signed in' : 'guest'}</p>;
		},
	};
});
vi.mock('./api/patientAdapter', async (importOriginal) => ({
	...(await importOriginal<typeof import('./api/patientAdapter')>()),
	// The waiting itself has its own tests: here every request gets its answer at once
	patientAdapter: (config: InternalAxiosRequestConfig) => server(config),
}));

const server = vi.fn<(config: InternalAxiosRequestConfig) => Promise<AxiosResponse>>();

const fail = (config: InternalAxiosRequestConfig, status?: number): never => {
	const response = status && { status, data: {}, statusText: '', headers: {}, config };
	throw new AxiosError('failed', 'ERR', config, null, response || undefined);
};

const openSite = async () => {
	// The store reads the saved session when it is created
	vi.resetModules();
	const [{ default: App }, { store }] = await Promise.all([
		import('./App'),
		import('./store/store'),
	]);
	render(
		<Provider store={store}>
			<MemoryRouter initialEntries={['/login']}>
				<App />
			</MemoryRouter>
		</Provider>,
	);
	return store;
};

describe('a saved session', () => {
	beforeEach(() => {
		window.history.pushState({}, '', '/login');
		sessionStorage.setItem('auth', JSON.stringify({ token: 'expired', refreshToken: 'refresh' }));
		sessionStorage.setItem('userProfile', JSON.stringify({ id: 1, role: 'CUSTOMER' }));
		localStorage.setItem('theme', 'light'); // without it the page asks matchMedia, which jsdom lacks
		server.mockReset();
	});

	afterEach(() => {
		sessionStorage.clear();
		localStorage.clear();
		vi.unstubAllGlobals();
	});

	const isRefresh = (config: InternalAxiosRequestConfig) => config.url?.endsWith('/auth/refresh');

	it.each([
		['the profile', async (c: InternalAxiosRequestConfig) => fail(c)],
		['a broken profile', async (c: InternalAxiosRequestConfig) => fail(c, 500)],
		['the new token', async (c: InternalAxiosRequestConfig) => fail(c, isRefresh(c) ? 503 : 401)],
		['too many tokens', async (c: InternalAxiosRequestConfig) => fail(c, isRefresh(c) ? 429 : 401)],
	])('survives when the server has no answer: %s', async (_, answer) => {
		server.mockImplementation(answer);
		await openSite();

		expect(await screen.findByText('signed in')).toBeInTheDocument();
		expect(sessionStorage.getItem('auth')).toContain('refresh');
	});

	it('ends when the server refuses it', async () => {
		server.mockImplementation(async (config) => fail(config, 401));
		await openSite();

		expect(await screen.findByText('guest')).toBeInTheDocument();
		expect(sessionStorage.getItem('auth')).toBeNull();
	});

	it('does not come back when the profile arrives after signing out', async () => {
		let answerProfile = () => {};
		server.mockImplementation(
			(config) =>
				new Promise((resolve) => {
					answerProfile = () =>
						resolve({ data: { id: 1 }, status: 200, statusText: '', headers: {}, config });
				}),
		);
		const store = await openSite();
		await waitFor(() => expect(server).toHaveBeenCalled());

		sessionStorage.clear();
		act(() => {
			store.dispatch({ type: 'auth/setUser', payload: null });
		});
		await act(async () => answerProfile());

		expect(screen.getByText('guest')).toBeInTheDocument();
	});

	it.each([
		['a profile', 200],
		['a refusal', 401],
	])('%s for the old session does not touch the next visitor', async (_, status) => {
		let answerProfile = () => {};
		server.mockImplementation(
			(config) =>
				new Promise((resolve, reject) => {
					answerProfile = () => {
						if (status === 200)
							resolve({ data: { id: 1 }, status, statusText: '', headers: {}, config });
						else
							reject(
								new AxiosError('failed', 'ERR', { ...config, url: '/auth/' }, null, {
									status,
									data: {},
									statusText: '',
									headers: {},
									config,
								}),
							);
					};
				}),
		);
		const store = await openSite();
		await waitFor(() => expect(server).toHaveBeenCalled());

		const nextAuth = JSON.stringify({ token: 'other', refreshToken: 'other' });
		sessionStorage.setItem('auth', nextAuth);
		act(() => {
			store.dispatch({ type: 'auth/logout/fulfilled' });
			store.dispatch({ type: 'auth/login/fulfilled', payload: { id: 2 } });
		});
		await act(async () => answerProfile());

		expect(store.getState().auth.user).toEqual({ id: 2 });
		expect(sessionStorage.getItem('auth')).toBe(nextAuth);
	});

	it('does not save a new token that arrives after signing out', async () => {
		let isSignedOut = false;
		server.mockImplementation(async (config) => {
			if (!isRefresh(config)) return fail(config, isSignedOut ? undefined : 401);
			isSignedOut = true;
			sessionStorage.clear();
			const data = { token: 'new', refreshToken: 'new' };
			return { data, status: 200, statusText: '', headers: {}, config };
		});
		await openSite();

		expect(await screen.findByText('guest')).toBeInTheDocument();
		expect(sessionStorage.getItem('auth')).toBeNull();
	});

	describe('when the visitor signs in again before the old token is answered', () => {
		const NEW_SESSION = JSON.stringify({ token: 'other', refreshToken: 'other' });

		it.each([
			['a new token', 200],
			['a refusal', 401],
		])('%s for the old session changes nothing', async (_, status) => {
			const { default: api } = await import('./api/axios');
			window.history.pushState({}, '', '/accommodations');
			server.mockImplementation(async (config) => {
				if (!isRefresh(config)) return fail(config, 401);
				sessionStorage.setItem('auth', NEW_SESSION);
				if (status !== 200) return fail(config, status);
				const data = { token: 'late', refreshToken: 'late' };
				return { data, status, statusText: '', headers: {}, config };
			});

			await expect(api.get('/bookings/my')).rejects.toBeInstanceOf(Error);

			expect(sessionStorage.getItem('auth')).toBe(NEW_SESSION);
		});
	});

	describe('requests refused because the token is too old', () => {
		const tokenOf = (sub: number, version: string) =>
			`x.${btoa(JSON.stringify({ sub, version }))}.x`;
		const save = (sub: number, version: string) =>
			sessionStorage.setItem(
				'auth',
				JSON.stringify({ token: tokenOf(sub, version), refreshToken: version }),
			);
		const ok = (config: InternalAxiosRequestConfig, data: unknown) => ({
			data,
			status: 200,
			statusText: '',
			headers: {},
			config,
		});
		const isNew = (config: InternalAxiosRequestConfig) =>
			config.headers.Authorization === `Bearer ${tokenOf(1, 'new')}`;

		const openPage = (pathname: string) => {
			const location = { pathname, reload: vi.fn() };
			vi.stubGlobal('location', location);
			return location;
		};
		/** A public listing route: a guest gets an answer, an old token does not. */
		const publicRoute = (config: InternalAxiosRequestConfig, refreshStatus: number) => {
			if (isRefresh(config)) {
				if (refreshStatus !== 200) return fail(config, refreshStatus);
				return ok(config, { token: tokenOf(1, 'new'), refreshToken: 'new' });
			}
			if (!config.headers.Authorization) return ok(config, 'guest');
			return isNew(config) ? ok(config, 'owner') : fail(config, 401);
		};

		it('are renewed on a public page, so an owner is not taken for a guest', async () => {
			const { default: api } = await import('./api/axios');
			const expiredToken = `x.${btoa(JSON.stringify({ sub: 1, exp: 1 }))}.x`;
			sessionStorage.setItem('auth', JSON.stringify({ token: expiredToken, refreshToken: 'old' }));
			server.mockImplementation(async (config) => publicRoute(config, 200));

			expect((await api.get('/accommodations/1')).data).toBe('owner');
		});

		it.each([
			['/accommodations/1', 1],
			['/login', 0],
		])('end the session without leaving %s', async (pathname, reloads) => {
			const { default: api } = await import('./api/axios');
			const location = openPage(pathname);
			save(1, 'old');
			server.mockImplementation(async (config) => publicRoute(config, 401));

			await expect(api.get('/accommodations/1')).rejects.toBeInstanceOf(Error);

			expect(sessionStorage.getItem('auth')).toBeNull();
			expect(location).toMatchObject({ pathname });
			expect(location.reload).toHaveBeenCalledTimes(reloads);
			expect((await api.get('/accommodations/1')).data).toBe('guest');
		});

		it('are all repeated with one new token', async () => {
			const { default: api } = await import('./api/axios');
			save(1, 'old');
			server.mockImplementation(async (config) => {
				if (isRefresh(config)) return ok(config, { token: tokenOf(1, 'new'), refreshToken: 'new' });
				return isNew(config) ? ok(config, config.url) : fail(config, 401);
			});

			const answers = await Promise.all([api.get('/a'), api.get('/b')]);

			expect(answers.map(({ data }) => data)).toEqual(['/a', '/b']);
			expect(server.mock.calls.filter(([config]) => isRefresh(config))).toHaveLength(1);
		});

		it('all fail when there is no new token', async () => {
			const { default: api } = await import('./api/axios');
			save(1, 'old');
			server.mockImplementation(async (config) => fail(config, isRefresh(config) ? 503 : 401));

			const results = await Promise.allSettled([api.get('/a'), api.get('/b')]);

			expect(results.map(({ status }) => status)).toEqual(['rejected', 'rejected']);
		});

		it.each([
			['another person', () => save(2, 'other')],
			['a guest', () => sessionStorage.clear()],
		])('are not repeated for %s', async (_, change) => {
			const { default: api } = await import('./api/axios');
			const location = openPage('/accommodations');
			save(1, 'old');
			server.mockImplementation(async (config) => {
				change();
				return fail(config, 401);
			});

			await expect(api.post('/bookings', {})).rejects.toBeInstanceOf(Error);

			expect(server).toHaveBeenCalledTimes(1);
			expect(location.reload).not.toHaveBeenCalled();
		});
	});
});
