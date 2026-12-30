import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	ANNA,
	answerAs,
	authorization,
	BORYS,
	type Config,
	callsOf,
	cleanUp,
	fail,
	isHeaderOfPerson,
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

describe('opening the site', () => {
	it('signs the person in again and keeps no token where a script can read it', async () => {
		sessionStorage.setItem('auth', '{"token":"old"}');
		sessionStorage.setItem('userProfile', '{}');
		const { store } = await openSignedIn();

		expect(store.getState().auth.user).toMatchObject({ ...ANNA, cleanRole: 'CUSTOMER' });
		expect(savedMark()).toEqual(MARK);
		expect(JSON.stringify({ ...localStorage })).not.toContain('token');
		expect(sessionStorage).toHaveLength(0);
	});

	it.each([
		['no mark', () => localStorage.removeItem('session')],
		['a broken mark', () => saveMark('{')],
		['a mark of another form', () => saveMark({ signInId: 5 })],
	])('with %s shows the guest site and asks for no session', async (_, prepare) => {
		prepare();
		const { state } = await openSite('/listing');

		expect(await screen.findByText('listing for a guest')).toBeInTheDocument();
		expect(state()).toBe('guest');
		expect(callsOf(isRefresh)).toHaveLength(0);
	});

	it('takes a new role from the answer', async () => {
		server.mockImplementation(answerAs({ ...ANNA, role: 'MANAGER' }));
		const { store } = await openSignedIn();

		expect(store.getState().auth.user?.cleanRole).toBe('MANAGER');
		expect(savedMark()).toEqual({ ...MARK, role: 'MANAGER' });
	});
});

describe('while the session is being restored', () => {
	it('the header is already the one of the person, closed pages and requests wait', async () => {
		const refresh = later();
		const answer = answerAs(ANNA);
		server.mockImplementation((config) => (isRefresh(config) ? refresh.answer : answer(config)));
		const { api } = await openSite('/closed');
		const request = api.get('/accommodations/7');
		await act(async () => {});

		expect(isHeaderOfPerson()).toBe(true);
		expect(screen.queryByText('closed page')).not.toBeInTheDocument();
		expect(server).toHaveBeenCalledTimes(1);

		await refresh.finish(() => ok({} as Config, { token: 'token', user: ANNA }));

		expect(await screen.findByText('closed page')).toBeInTheDocument();
		expect((await request).data).toEqual({ name: ANNA.email });
	});

	it('an owner is not taken for a guest on a public page', async () => {
		await openSite('/listing');

		expect(await screen.findByText(`listing for ${ANNA.email}`)).toBeInTheDocument();
		expect(callsOf((config) => !isRefresh(config) && !authorization(config))).toHaveLength(0);
	});

	it('the sign-in page waits, then leads on', async () => {
		const refresh = later();
		server.mockReturnValue(refresh.answer);
		await openSite('/login');
		expect(screen.queryByPlaceholderText('Password')).not.toBeInTheDocument();

		await refresh.finish(() => ok({} as Config, { token: 'token', user: ANNA }));

		expect(await screen.findByText('home')).toBeInTheDocument();
	});

	it.each([200, 401])('a late answer (%i) does not touch a new sign-in', async (status) => {
		const refresh = later();
		server.mockImplementation(async (config) => {
			if (isRefresh(config)) return refresh.answer;
			if (config.url === '/auth/demo') return ok(config, { token: 'second', user: ANNA });
			return ok(config, {});
		});
		const { api, state } = await openSite();
		const booking = api.post('/bookings', {}).catch((err: unknown) => err);
		signOut();
		fireEvent.click(await screen.findByRole('button', { name: 'Try as guest' }));
		await waitFor(() => expect(state()).toBe('signedIn'));
		const newMark = savedMark();

		await refresh.finish(() =>
			status === 200 ? ok({} as Config, { token: 'late', user: ANNA }) : fail({} as Config, status),
		);
		await api.get('/a');

		expect(state()).toBe('signedIn');
		expect(savedMark()).toEqual(newMark);
		expect(callsOf(({ url }) => url === '/a').map(authorization)).toEqual(['Bearer second']);
		// It was started in the old session
		expect(await booking).toBeInstanceOf(Error);
		expect(callsOf(({ url }) => url === '/bookings')).toHaveLength(0);
	});

	it('another person who signs in meanwhile in another tab is noticed', async () => {
		const refresh = later();
		server.mockReturnValueOnce(refresh.answer);
		await openSite();
		saveMark(OTHER_MARK);
		server.mockImplementation(answerAs(BORYS));

		await refresh.finish(() => ok({} as Config, { token: 'late', user: ANNA }));

		expect(reload).toHaveBeenCalledTimes(1);
		expect(savedMark()).toEqual(OTHER_MARK);
	});

	it('signing out wins over a token that arrives later', async () => {
		const refresh = later();
		server.mockImplementation(async (config) =>
			isRefresh(config) ? refresh.answer : ok(config, {}),
		);
		const { state, api } = await openSite();
		signOut();
		expect(await screen.findByPlaceholderText('Password')).toBeInTheDocument();

		await refresh.finish(() => ok({} as Config, { token: 'late', user: ANNA }));
		await api.get('/accommodations/7');

		expect(state()).toBe('guest');
		expect(savedMark()).toBeNull();
		expect(authorization(server.mock.lastCall?.[0] as Config)).toBeUndefined();
	});
});

describe('when the server refuses the session', () => {
	beforeEach(() => {
		server.mockImplementation(async (config) =>
			isRefresh(config) ? fail(config, 401) : ok(config, { name: 'a guest' }),
		);
	});

	it.each([
		['/closed', 'Password'],
		['/login', 'Password'],
	])('%s shows the sign-in', async (address, placeholder) => {
		const { state } = await openSite(address);

		expect(await screen.findByPlaceholderText(placeholder)).toBeInTheDocument();
		expect(state()).toBe('guest');
		expect(savedMark()).toBeNull();
		expect(reload).not.toHaveBeenCalled();
	});

	it('a public page opens as for a guest', async () => {
		await openSite('/listing');

		expect(await screen.findByText('listing for a guest')).toBeInTheDocument();
		expect(isHeaderOfPerson()).toBe(false);
	});
});

describe('when the server gives no clear answer about the session', () => {
	it.each([
		['no answer', undefined, /demo server is not answering/],
		['503', 503, /demo server is not answering/],
		['500', 500, /Could not check your sign-in/],
		['429', 429, /Could not check your sign-in/],
	])('%s: a closed page explains it, and trying again opens the page', async (_, status, text) => {
		server.mockImplementationOnce(async (config) => fail(config, status));
		const { state } = await openSite('/closed');

		expect(await screen.findByText(text)).toBeInTheDocument();
		expect(state()).toBe('unconfirmed');
		expect(isHeaderOfPerson()).toBe(true);
		expect(savedMark()).toEqual(MARK);

		press('Try again');
		expect(await screen.findByText('closed page')).toBeInTheDocument();
		expect(callsOf(isRefresh)).toHaveLength(2);
	});

	it('while trying again the page waits instead of showing the error', async () => {
		server.mockImplementationOnce(async (config) => fail(config, 503));
		const { state } = await openSite('/closed');
		await screen.findByText(/demo server is not answering/);
		server.mockReturnValue(new Promise(() => {}));

		press('Try again');

		expect(state()).toBe('restoring');
		expect(screen.queryByText(/demo server is not answering/)).not.toBeInTheDocument();
	});

	it('a public page shows its error, not the page of a guest, and tries again', async () => {
		server.mockImplementationOnce(async (config) => fail(config, 503));
		const { state } = await openSite('/listing');
		expect(await screen.findByText('Listing failed')).toBeInTheDocument();

		press('Try again');

		expect(await screen.findByText(`listing for ${ANNA.email}`)).toBeInTheDocument();
		expect(state()).toBe('signedIn');
	});
});

describe('a token that is too old', () => {
	/** From now on only the token `new` is good. */
	const expire = (refreshStatus = 200) =>
		server.mockReset().mockImplementation(async (config) => {
			if (isRefresh(config) && refreshStatus !== 200) return fail(config, refreshStatus);
			return answerAs(ANNA, 'new')(config);
		});

	it('is renewed once for all requests, and each one is repeated', async () => {
		const { api } = await openSignedIn();
		expire();

		const answers = await Promise.all([api.get('/a'), api.post('/b', { days: 2 })]);

		expect(answers.map(({ data }) => data.name)).toEqual([ANNA.email, ANNA.email]);
		expect(callsOf(isRefresh)).toHaveLength(1);
		expect(callsOf(({ url }) => url === '/b').map(({ data }) => data)).toEqual([
			'{"days":2}',
			'{"days":2}',
		]);
	});

	it('is not renewed again for a refusal that comes after the new token', async () => {
		const { api } = await openSignedIn();
		expire();
		const slow = later();
		const answer = answerAs(ANNA, 'new');
		server.mockImplementation((config) =>
			config.url === '/slow' && authorization(config) === 'Bearer token'
				? slow.answer.catch(() => fail(config, 401))
				: answer(config),
		);
		const request = api.get('/slow');
		await api.get('/fast');

		await slow.finish(() => fail({} as Config));

		expect((await request).data.name).toBe(ANNA.email);
		expect(callsOf(isRefresh)).toHaveLength(1);
	});

	it('a request is repeated only once', async () => {
		const { api } = await openSignedIn();
		server
			.mockReset()
			.mockImplementation(async (config) =>
				isRefresh(config) ? ok(config, { token: 'new', user: ANNA }) : fail(config, 401),
			);

		await expect(api.get('/a')).rejects.toMatchObject({ response: { status: 401 } });
		expect(server).toHaveBeenCalledTimes(3);
		expect(savedMark()).toEqual(MARK);
	});

	it.each([
		['no answer', undefined],
		['503', 503],
		['429', 429],
	])('stays when the server cannot renew it: %s', async (_, status) => {
		const { api, state } = await openSignedIn();
		server
			.mockReset()
			.mockImplementation(async (config) => fail(config, isRefresh(config) ? status : 401));

		const results = await Promise.allSettled([api.get('/a'), api.get('/b')]);

		expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected']);
		expect(state()).toBe('signedIn');
		expect(savedMark()).toEqual(MARK);
		expect(reload).not.toHaveBeenCalled();
	});

	it('a refused booking is not called a possible one when the server stops answering', async () => {
		const { store } = await openSignedIn();
		const { createBooking } = await import('./store/slices/bookingsSlice');
		expire(503);

		const result = await store.dispatch(
			createBooking({ accommodationId: 7, checkInDate: '2027-02-01', checkOutDate: '2027-02-03' }),
		);

		expect(result.payload).toBe('Failed to create booking');
	});

	it('ends the session when the server refuses to renew it', async () => {
		const { api, store } = await openSignedIn('/closed');
		store.dispatch({ type: 'user/fetchProfile/fulfilled', payload: ANNA });
		expire(401);

		await expect(api.get('/a')).rejects.toBeInstanceOf(Error);

		// A person can stop the reload, so the page must not depend on it
		expect(await screen.findByPlaceholderText('Password')).toBeInTheDocument();
		expect(store.getState().user.profile).toBeNull();
		expect(savedMark()).toBeNull();
		expect(reload).toHaveBeenCalledTimes(1);
	});
});
