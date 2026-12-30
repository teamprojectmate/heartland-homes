import axios, {
	type AxiosAdapter,
	AxiosError,
	CanceledError,
	type InternalAxiosRequestConfig,
} from 'axios';
import { trackRequest, trackWaitForInternet } from './connectionStatus';

/** The limit for one request together with all its repeats. */
export const MAX_WAIT_MS = 120_000;
export const REPEAT_PAUSE_MS = 3000;
export const OFFLINE_ERROR_CODE = 'ERR_OFFLINE';

/** What the hosting answers while the server itself is not ready. */
const NOT_READY_STATUSES = [502, 503, 504];

const REPEATABLE_POSTS = /\/auth\/(refresh|logout)$/;

export const isNoAnswer = (err: unknown): boolean =>
	axios.isAxiosError(err) &&
	!axios.isCancel(err) &&
	(!err.response || NOT_READY_STATUSES.includes(err.response.status));

/** The server answered and does not accept the session. Too many requests (429) is not such an answer. */
export const isRefusal = (err: unknown): boolean => {
	const status = axios.isAxiosError(err) ? err.response?.status : undefined;
	return status !== undefined && status >= 400 && status < 500 && status !== 429;
};

const offlineError = (config: InternalAxiosRequestConfig) =>
	new AxiosError('No internet connection', OFFLINE_ERROR_CODE, config);

/** Ends after the time or on the browser event; fails when the page cancels the request. */
const wait = (ms: number, config: InternalAxiosRequestConfig, event?: string) =>
	new Promise<void>((resolve, reject) => {
		const finish = () => {
			clearTimeout(timer);
			if (event) window.removeEventListener(event, finish);
			config.signal?.removeEventListener?.('abort', finish);
			if (config.signal?.aborted) reject(new CanceledError(undefined, undefined, config));
			else resolve();
		};
		const timer = setTimeout(finish, ms);
		if (event) window.addEventListener(event, finish);
		config.signal?.addEventListener?.('abort', finish);
	});

const waitForInternet = async (deadline: number, config: InternalAxiosRequestConfig) => {
	const stopTracking = trackWaitForInternet();
	try {
		await wait(deadline - Date.now(), config, 'online');
	} finally {
		stopTracking();
	}
	if (!navigator.onLine) throw offlineError(config);
};

const send = (config: InternalAxiosRequestConfig, timeout: number) =>
	// 0 would mean "no limit"
	axios.getAdapter(axios.defaults.adapter)({ ...config, timeout: Math.max(timeout, 1) });

const sendWithRepeats: AxiosAdapter = async (config) => {
	const deadline = Date.now() + MAX_WAIT_MS;

	for (;;) {
		if (!navigator.onLine) await waitForInternet(deadline, config);
		try {
			return await send(config, deadline - Date.now());
		} catch (err: unknown) {
			if (!isNoAnswer(err) || Date.now() + REPEAT_PAUSE_MS >= deadline) throw err;
		}
		await wait(REPEAT_PAUSE_MS, config);
	}
};

const sendOnce: AxiosAdapter = (config) => {
	if (!navigator.onLine) throw offlineError(config);
	return send(config, MAX_WAIT_MS);
};

/**
 * Waits for a sleeping server. Only what changes nothing the second time is repeated: a booking
 * or a payment that got no answer may still have been done.
 */
export const patientAdapter: AxiosAdapter = async (config) => {
	const isSafeToRepeat =
		config.method?.toLowerCase() === 'get' || REPEATABLE_POSTS.test(config.url ?? '');
	const finish = trackRequest();
	try {
		return await (isSafeToRepeat ? sendWithRepeats : sendOnce)(config);
	} finally {
		finish();
	}
};
