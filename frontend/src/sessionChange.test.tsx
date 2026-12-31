import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	ANNA,
	answerAs,
	authorization,
	BORYS,
	bar,
	type Config,
	callsOf,
	cleanUp,
	fail,
	inOtherTab,
	isLogout,
	isRefresh,
	later,
	MARK,
	OTHER_MARK,
	ok,
	openSignedIn,
	openSite,
	press,
	reload,
	savedMark,
	saveMark,
	server,
	signOut,
	startSignedIn,
} from './test/sessionSite';

beforeEach(startSignedIn);
afterEach(cleanUp);

describe('signing out', () => {
	it('sends the token from memory, forgets the person and opens the sign-in', async () => {
		const { store } = await openSignedIn();
		store.dispatch({ type: 'user/fetchProfile/fulfilled', payload: ANNA });
		signOut();

		expect(await screen.findByPlaceholderText('Password')).toBeInTheDocument();
		expect(callsOf(isLogout).map(authorization)).toEqual(['Bearer token']);
		expect(savedMark()).toBeNull();
		expect(store.getState()).toMatchObject({
			auth: { session: 'guest', user: null },
			user: { profile: null },
		});
	});

	it.each([
		['no answer', undefined, /demo server is not answering/],
		['503', 503, /demo server is not answering/],
		['500', 500, /you are still signed in/],
		['429', 429, /you are still signed in/],
	])('counts only when the server says so: %s', async (_, status, text) => {
		const { state } = await openSignedIn('/closed');
		server.mockImplementationOnce(async (config) => fail(config, status));
		signOut();

		expect(await screen.findByText(text)).toBeInTheDocument();
		expect(state()).toBe('signedIn');
		expect(savedMark()).toEqual(MARK);
		expect(screen.getByText('closed page')).toBeInTheDocument();

		signOut();
		expect(await screen.findByPlaceholderText('Password')).toBeInTheDocument();
		expect(screen.queryByText(text)).not.toBeInTheDocument();
	});

	it('the message about a failure goes away with the next try', async () => {
		await openSignedIn();
		server.mockImplementationOnce(async (config) => fail(config, 429));
		signOut();
		await screen.findByText(/you are still signed in/);
		server.mockReturnValue(new Promise(() => {}));
		signOut();

		await waitFor(() =>
			expect(screen.queryByText(/you are still signed in/)).not.toBeInTheDocument(),
		);
	});

	it('does not erase the person who has just signed in in another tab', async () => {
		await openSignedIn();
		const answer = later();
		server.mockReturnValue(answer.answer);
		signOut();
		await act(async () => {});
		saveMark(OTHER_MARK);
		await answer.finish(() => ok({} as Config, {}));

		expect(savedMark()).toEqual(OTHER_MARK);
	});

	it('is done when the session ends by itself meanwhile', async () => {
		const refresh = later();
		const answer = later();
		server.mockImplementation((config) => (isRefresh(config) ? refresh.answer : answer.answer));
		const { state } = await openSite('/listing');
		signOut();
		await act(async () => {});
		const [sent] = callsOf(isLogout);
		await refresh.finish(() => fail({} as Config, 401));
		await answer.finish(() => ok(sent, {}));

		expect(await screen.findByPlaceholderText('Password')).toBeInTheDocument();
		expect(state()).toBe('guest');
		expect(screen.queryByText(/you are still signed in/)).not.toBeInTheDocument();
	});

	it.each([200, 429])('a late answer (%i) does not touch the next person', async (status) => {
		const { state } = await openSignedIn();
		const answer = later();
		server.mockReturnValue(answer.answer);
		signOut();
		await act(async () => {});
		const [sent] = callsOf(isLogout);
		server.mockImplementation(answerAs(BORYS));
		await inOtherTab(() => saveMark(OTHER_MARK));
		await answer.finish(() => (status === 200 ? ok(sent, {}) : fail(sent, status)));

		expect(savedMark()).toEqual(OTHER_MARK);
		expect(state()).toBe('signedIn');
		expect(screen.queryByText(/you are still signed in/)).not.toBeInTheDocument();
	});

	it('a second click while the first one is on its way does nothing', async () => {
		await openSignedIn();
		const answer = later();
		server.mockReturnValue(answer.answer);
		signOut();
		await waitFor(() => expect(bar().getByRole('button', { name: 'Sign Out' })).toBeDisabled());
		signOut();
		await answer.finish(() => ok({} as Config, {}));

		expect(await screen.findByPlaceholderText('Password')).toBeInTheDocument();
		expect(callsOf(isLogout)).toHaveLength(1);
	});

	it('an answer for the previous person never reaches the page', async () => {
		const { api } = await openSignedIn();
		const profile = later();
		server.mockImplementation((config) =>
			isLogout(config)
				? Promise.resolve(ok(config, {}))
				: profile.answer.then((response) => ({ ...response, config })),
		);
		const request = api.get('/users/me').then(
			() => 'answered',
			() => 'dropped',
		);
		await act(async () => {});
		signOut();
		await screen.findByPlaceholderText('Password');

		await profile.finish(() => ok({} as Config, ANNA));

		expect(await request).toBe('dropped');
	});
});

describe('signing in', () => {
	it.each([
		['the form', '/auth/login'],
		['the demo', '/auth/demo'],
	])('with %s opens a session of its own', async (_, url) => {
		localStorage.removeItem('session');
		const { api, state } = await openSite('/login');
		server.mockImplementation(async (config) =>
			ok(config, config.url === url ? { token: 'token', user: ANNA } : {}),
		);
		if (url === '/auth/demo') press('Try as guest');
		else {
			const fill = (name: string, value: string) =>
				fireEvent.change(screen.getByPlaceholderText(name), { target: { value } });
			fill('Email', ANNA.email);
			fill('Password', 'password');
			press('Sign In');
		}
		await waitFor(() => expect(state()).toBe('signedIn'));
		await api.get('/a');

		expect(savedMark()).toEqual({ ...MARK, signInId: expect.stringMatching(/^.{10,}$/) });
		expect(authorization(server.mock.lastCall?.[0] as Config)).toBe('Bearer token');
	});
});

describe('a new sign-in of the same person', () => {
	it.each([401, 200])('is not touched by a late answer (%i) about the old one', async (status) => {
		const { api, state } = await openSignedIn();
		const old = later();
		server.mockImplementation(async (config) => {
			if (config.url === '/bookings') return old.answer;
			if (config.url === '/auth/demo') return ok(config, { token: 'second', user: ANNA });
			return ok(config, {});
		});
		let sent = {} as Config;
		const request = api.post('/bookings', {}).catch((err: unknown) => err);
		await waitFor(() => {
			sent = callsOf(({ url }) => url === '/bookings')[0];
			expect(sent).toBeDefined();
		});
		signOut();
		fireEvent.click(await screen.findByRole('button', { name: 'Try as guest' }));
		await waitFor(() => expect(state()).toBe('signedIn'));
		const newMark = savedMark();

		await old.finish(() => (status === 200 ? ok(sent, {}) : fail(sent, status)));

		expect(await request).toBeInstanceOf(Error);
		expect(newMark.signInId).not.toBe(MARK.signInId);
		expect(savedMark()).toEqual(newMark);
		expect(callsOf(({ url }) => url === '/bookings')).toHaveLength(1);
		expect(callsOf(isRefresh)).toHaveLength(1);
		expect(reload).not.toHaveBeenCalled();
	});
});

describe('another tab', () => {
	it.each([
		['signs out', () => localStorage.removeItem('session')],
		['signs another person in', () => saveMark(OTHER_MARK)],
	])('%s: this one forgets the person first, then reloads', async (_, change) => {
		const { store } = await openSignedIn('/closed');
		store.dispatch({ type: 'user/fetchProfile/fulfilled', payload: ANNA });
		fireEvent.change(screen.getByLabelText('draft'), { target: { value: 'a letter of Anna' } });
		server.mockReset().mockImplementation(answerAs(BORYS));
		reload.mockImplementation(() => {
			expect(store.getState().user.profile).toBeNull();
			expect(store.getState().auth.user?.id).not.toBe(ANNA.id);
		});

		await inOtherTab(change);

		expect(reload).toHaveBeenCalledTimes(1);
		expect(reload.mock.results[0].type).toBe('return');
		expect(screen.queryByDisplayValue('a letter of Anna')).not.toBeInTheDocument();
	});

	it('a reload that the person stopped leaves the page to the new person', async () => {
		const { store, state } = await openSignedIn('/closed');
		server.mockReset().mockImplementation(answerAs(BORYS, 'other'));

		await inOtherTab(() => saveMark(OTHER_MARK));

		await waitFor(() => expect(state()).toBe('signedIn'));
		expect(store.getState().auth.user).toMatchObject(BORYS);
	});

	it('signs somebody in: the page of a guest reloads', async () => {
		localStorage.removeItem('session');
		server.mockImplementation(answerAs(BORYS));
		await openSite();
		await inOtherTab(() => saveMark(OTHER_MARK));

		expect(reload).toHaveBeenCalledTimes(1);
	});

	it.each([
		['the role of the same sign-in', () => saveMark({ ...MARK, role: 'MANAGER' })],
		['the language', () => localStorage.setItem('language', 'uk')],
	])('changes only %s: nothing happens here', async (_, change) => {
		const { state } = await openSignedIn();
		await inOtherTab(change);

		expect(reload).not.toHaveBeenCalled();
		expect(state()).toBe('signedIn');
	});

	it('a page that comes back from memory notices what it has missed', async () => {
		await openSignedIn();
		localStorage.removeItem('session');
		await act(async () => void window.dispatchEvent(new Event('pageshow')));

		expect(reload).toHaveBeenCalledTimes(1);
	});

	it('nothing is sent for the next person before this tab has noticed them', async () => {
		const { api } = await openSignedIn();
		saveMark(OTHER_MARK);
		server.mockReset().mockImplementation(answerAs(BORYS));

		await act(async () => {
			await expect(api.post('/bookings', {})).rejects.toBeInstanceOf(Error);
			await expect(api.post('/auth/logout', {})).resolves.toBeDefined();
		});

		expect(callsOf(({ url }) => url === '/bookings')).toHaveLength(0);
		expect(reload).toHaveBeenCalledTimes(1);
	});

	it.each([
		['when the site opens', null],
		['when a token is renewed', 401],
	])('signed another person in and was closed at once: %s', async (_, refused) => {
		if (refused) {
			const { api } = await openSignedIn();
			server.mockReset().mockImplementation(answerAs(BORYS, 'other'));
			await act(() => expect(api.post('/bookings', {})).rejects.toBeInstanceOf(Error));
			expect(callsOf(({ url }) => url === '/bookings')).toHaveLength(1);
		} else {
			server.mockImplementation(answerAs(BORYS, 'other'));
			await openSite();
		}

		await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
		expect(savedMark()).toMatchObject({ userId: BORYS.id, role: 'MANAGER' });
		expect(savedMark().signInId).not.toBe(MARK.signInId);
	});
});
