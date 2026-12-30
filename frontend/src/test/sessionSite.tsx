import '../i18n';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { expect, vi } from 'vitest';

export type Config = InternalAxiosRequestConfig;

export const server = vi.fn<(config: Config) => Promise<AxiosResponse>>();
export const reload = vi.fn();

export const ANNA = { id: 1, role: 'CUSTOMER', email: 'anna@example.com', isDemo: false };
export const BORYS = { id: 2, role: 'MANAGER', email: 'borys@example.com', isDemo: false };
export const MARK = { signInId: 'first', userId: 1, role: 'CUSTOMER', isDemo: false };
export const OTHER_MARK = { signInId: 'second', userId: 2, role: 'MANAGER', isDemo: false };

export const ok = (config: Config, data: unknown): AxiosResponse => ({
	data,
	status: 200,
	statusText: '',
	headers: {},
	config,
});
export const fail = (config: Config, status?: number): never => {
	const response = status && { status, data: {}, statusText: '', headers: {}, config };
	throw new AxiosError('failed', 'ERR', config, null, response || undefined);
};
export const isRefresh = (config: Config) => config.url === '/api/auth/refresh';
export const isLogout = (config: Config) => config.url === '/auth/logout';
export const authorization = (config: Config) => config.headers.Authorization;
export const callsOf = (is: (config: Config) => unknown) =>
	server.mock.calls.map(([config]) => config).filter(is);

/** Answers like the API: a listing says for whom it was read. */
export const answerAs =
	(user: typeof ANNA, token = 'token') =>
	async (config: Config) => {
		if (isRefresh(config)) return ok(config, { token, user });
		if (isLogout(config)) return ok(config, {});
		if (!authorization(config)) return ok(config, { name: 'a guest' });
		if (authorization(config) !== `Bearer ${token}`) return fail(config, 401);
		return ok(config, { name: user.email });
	};

/** A request that is answered when the test says so. */
export const later = () => {
	let finish = (_: () => AxiosResponse) => {};
	const answer = new Promise<AxiosResponse>((resolve, reject) => {
		finish = (make) => {
			try {
				resolve(make());
			} catch (err) {
				reject(err);
			}
		};
	});
	return { answer, finish: (make: () => AxiosResponse) => act(async () => finish(make)) };
};

export const saveMark = (mark: object | string) =>
	localStorage.setItem('session', typeof mark === 'string' ? mark : JSON.stringify(mark));
export const savedMark = () => JSON.parse(localStorage.getItem('session') ?? 'null');
export const inOtherTab = (change: () => void) =>
	act(async () => {
		change();
		window.dispatchEvent(new StorageEvent('storage', { key: 'session' }));
	});

export const openSite = async (address = '/') => {
	// The mark is read when the module loads, as in a new browser tab
	vi.resetModules();
	vi.doMock('../routes/AppRoutes', () => import('./threePages'));
	vi.doMock('../api/patientAdapter', async (importOriginal) => ({
		...(await importOriginal<typeof import('../api/patientAdapter')>()),
		// The waiting itself has its own tests: here every request gets its answer at once
		patientAdapter: (config: Config) => server(config),
	}));
	const [{ default: App }, { store }, { default: api }] = await Promise.all([
		import('../App'),
		import('../store/store'),
		import('../api/axios'),
	]);
	const { container } = render(
		<Provider store={store}>
			<MemoryRouter initialEntries={[address]}>
				<App />
			</MemoryRouter>
		</Provider>,
	);
	return { store, api, container, state: () => store.getState().auth.session };
};
export const openSignedIn = async (address?: string) => {
	const site = await openSite(address);
	await waitFor(() => expect(site.state()).toBe('signedIn'));
	return site;
};

export const bar = () => within(screen.getByRole('navigation', { name: 'Main navigation' }));
export const signOut = () => fireEvent.click(bar().getByRole('button', { name: 'Sign Out' }));
export const isHeaderOfPerson = () => Boolean(bar().queryByRole('button', { name: 'Sign Out' }));
export const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

export const startSignedIn = () => {
	localStorage.setItem('theme', 'light'); // without it the page asks matchMedia, which jsdom lacks
	saveMark(MARK);
	server.mockReset().mockImplementation(answerAs(ANNA));
	reload.mockReset();
	vi.stubGlobal('location', { pathname: '/', reload });
};

export const cleanUp = () => {
	localStorage.clear();
	sessionStorage.clear();
	vi.unstubAllGlobals();
};
