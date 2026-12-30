import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	getApiErrorMessage,
	isConnectionMessage,
	MAY_BE_DONE,
} from '../utils/accommodationPayload';
import { getConnectionStatus, SLOW_REQUEST_MS } from './connectionStatus';
import { MAX_WAIT_MS, patientAdapter, REPEAT_PAUSE_MS } from './patientAdapter';

const originalAdapter = axios.defaults.adapter;
const server = vi.fn<(config: InternalAxiosRequestConfig) => Promise<AxiosResponse>>();
const api = axios.create({ baseURL: 'http://api.test', adapter: patientAdapter });

const answer = async (config: InternalAxiosRequestConfig, status = 200) => {
	const response = { data: 'ok', status, statusText: '', headers: {}, config } as AxiosResponse;
	if (status < 400) return response;
	throw new AxiosError(`Status ${status}`, 'ERR', config, null, response);
};

const noAnswer = async (config: InternalAxiosRequestConfig) => {
	throw new AxiosError('Network Error', 'ERR_NETWORK', config);
};

/** Keeps the connection open until the time limit of the request, like a real browser. */
const hang = (config: InternalAxiosRequestConfig) =>
	new Promise<never>((_, reject) => {
		setTimeout(() => reject(new AxiosError('timeout', 'ECONNABORTED', config)), config.timeout);
	});

const setOnline = (isOnline: boolean) => {
	vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(isOnline);
	window.dispatchEvent(new Event(isOnline ? 'online' : 'offline'));
};

/** The result is caught at once, so a later failure is not an unhandled one. */
const settle = (request: Promise<AxiosResponse>) =>
	request.then(
		(response) => ({ data: response.data, error: null }),
		(error: unknown) => ({ data: null, error }),
	);

describe('patientAdapter', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		server.mockReset();
		axios.defaults.adapter = server;
		setOnline(true);
	});

	afterEach(() => {
		expect(getConnectionStatus()).toBe('ok');
		axios.defaults.adapter = originalAdapter;
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it.each([502, 503, 504])('repeats reading after the status %i', async (status) => {
		server.mockImplementationOnce((config) => answer(config, status)).mockImplementation(answer);

		const result = settle(api.get('/list'));
		await vi.advanceTimersByTimeAsync(REPEAT_PAUSE_MS);

		expect(await result).toEqual({ data: 'ok', error: null });
		expect(server).toHaveBeenCalledTimes(2);
	});

	it.each([400, 401, 404, 429, 500])(
		'does not repeat reading after the status %i',
		async (code) => {
			server.mockImplementation((config) => answer(config, code));

			expect((await settle(api.get('/list'))).error).toMatchObject({ response: { status: code } });
			expect(server).toHaveBeenCalledTimes(1);
		},
	);

	it.each(['post', 'put', 'patch', 'delete'] as const)('sends %s only once', async (method) => {
		server.mockImplementation(noAnswer);

		const { error } = await settle(api[method]('/bookings'));
		await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);

		expect(error).toMatchObject({ code: 'ERR_NETWORK' });
		expect(server).toHaveBeenCalledTimes(1);
	});

	it.each(['/auth/refresh', '/auth/logout'])(
		'repeats %s: twice is the same as once',
		async (url) => {
			server.mockImplementationOnce((config) => answer(config, 503)).mockImplementation(answer);

			const result = settle(api.post(url, {}));
			await vi.advanceTimersByTimeAsync(REPEAT_PAUSE_MS);

			expect(await result).toEqual({ data: 'ok', error: null });
			expect(server).toHaveBeenCalledTimes(2);
		},
	);

	it.each(['/auth/login', '/auth/demo', '/auth/registration'])(
		'sends %s only once',
		async (url) => {
			server.mockImplementation((config) => answer(config, 503));

			const { error } = await settle(api.post(url, {}));

			expect(error).toMatchObject({ response: { status: 503 } });
			expect(server).toHaveBeenCalledTimes(1);
		},
	);

	it('gives up reading after two minutes, repeats included', async () => {
		server.mockImplementation(noAnswer);
		const done = vi.fn();

		const result = settle(api.get('/list')).then((value) => {
			done();
			return value;
		});
		await vi.advanceTimersByTimeAsync(MAX_WAIT_MS - 2 * REPEAT_PAUSE_MS);
		expect(done).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(2 * REPEAT_PAUSE_MS);

		expect(done).toHaveBeenCalled();
		expect(getApiErrorMessage((await result).error, 'other')).toBe('The server is not answering');
	});

	it.each(['get', 'post'] as const)('ends a %s that hangs after two minutes', async (method) => {
		server.mockImplementation(hang);

		const result = settle(api[method]('/anything'));
		await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);

		const { error } = await result;
		expect(error).toMatchObject({ code: 'ECONNABORTED' });
		expect(server).toHaveBeenCalledTimes(1);
		expect(getApiErrorMessage(error, 'other', MAY_BE_DONE)).toBe(MAY_BE_DONE);
	});

	it('counts the time of the repeats when a later one hangs', async () => {
		server.mockImplementationOnce((config) => answer(config, 503)).mockImplementation(hang);
		const start = Date.now();

		const result = settle(api.get('/list')).then(() => Date.now() - start);
		await vi.advanceTimersByTimeAsync(2 * MAX_WAIT_MS);

		expect(await result).toBe(MAX_WAIT_MS);
	});

	it.each(['get', 'post'] as const)(
		'tells that the server wakes up during a slow %s',
		async (m) => {
			server.mockImplementation(hang);

			const result = settle(api[m]('/auth/login'));
			await vi.advanceTimersByTimeAsync(SLOW_REQUEST_MS - 1);
			expect(getConnectionStatus()).toBe('ok');
			await vi.advanceTimersByTimeAsync(1);
			expect(getConnectionStatus()).toBe('waking');

			await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);
			await result;
		},
	);

	describe('without the internet', () => {
		it('waits with reading and sends nothing until the internet is back', async () => {
			setOnline(false);
			server.mockImplementation(answer);

			const result = settle(api.get('/list'));
			await vi.advanceTimersByTimeAsync(10 * REPEAT_PAUSE_MS);
			expect(server).not.toHaveBeenCalled();
			expect(getConnectionStatus()).toBe('offline');

			setOnline(true);
			await vi.advanceTimersByTimeAsync(0);
			expect((await result).data).toBe('ok');
		});

		it('ends the wait after two minutes with its own text', async () => {
			setOnline(false);

			const result = settle(api.get('/list'));
			await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);

			expect(server).not.toHaveBeenCalled();
			expect(getApiErrorMessage((await result).error, 'other')).toBe('No internet connection');
		});

		it('continues when the internet disappears between two repeats', async () => {
			server.mockImplementationOnce(noAnswer).mockImplementation(answer);

			const result = settle(api.get('/list'));
			await vi.advanceTimersByTimeAsync(1);
			setOnline(false);
			await vi.advanceTimersByTimeAsync(5 * REPEAT_PAUSE_MS);
			expect(server).toHaveBeenCalledTimes(1);

			setOnline(true);
			await vi.advanceTimersByTimeAsync(0);
			expect((await result).data).toBe('ok');
		});

		it('refuses a booking at once: it was surely not sent', async () => {
			setOnline(false);

			const { error } = await settle(api.post('/bookings'));

			expect(server).not.toHaveBeenCalled();
			expect(getApiErrorMessage(error, 'other', MAY_BE_DONE)).toBe('No internet connection');
		});
	});

	it('stops repeating when the page cancels the request', async () => {
		server.mockImplementation(noAnswer);
		const controller = new AbortController();

		const result = settle(api.get('/list', { signal: controller.signal }));
		await vi.advanceTimersByTimeAsync(1);
		controller.abort();
		await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);

		expect(axios.isCancel((await result).error)).toBe(true);
		expect(server).toHaveBeenCalledTimes(1);
	});
});

describe('getApiErrorMessage', () => {
	it('prefers the reason that the API gives', () => {
		const err = { response: { data: { message: 'Selected dates are not available' } } };

		expect(getApiErrorMessage(err, 'other')).toBe('Selected dates are not available');
	});

	it('keeps the usual text for other errors', () => {
		expect(getApiErrorMessage(new Error('broken'), 'other')).toBe('other');
		expect(isConnectionMessage('Invalid credentials')).toBe(false);
	});
});
