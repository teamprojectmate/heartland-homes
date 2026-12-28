import axios from 'axios';
import { jwtDecode } from 'jwt-decode';
import qs from 'qs';
import { isRefusal, patientAdapter } from './patientAdapter';

declare module 'axios' {
	interface InternalAxiosRequestConfig {
		/** Whose session was open when the request left. */
		sentBy?: string;
	}
}

const API_URL = import.meta.env.VITE_API_URL;
if (!API_URL) {
	throw new Error('VITE_API_URL is not set. Copy frontend/.env.example to frontend/.env');
}

const instance = axios.create({
	baseURL: API_URL,
	adapter: patientAdapter,
	paramsSerializer: (params) => qs.stringify(params, { arrayFormat: 'repeat', allowDots: true }),
});

/** An old token is sent too: without it a public page would treat its owner as a guest instead of renewing it. */
const getAuthToken = (): string | null => {
	try {
		const auth = JSON.parse(sessionStorage.getItem('auth') || 'null');
		return auth?.token ?? null;
	} catch {
		return null;
	}
};

const getRefreshToken = (): string | null => {
	try {
		const auth = JSON.parse(sessionStorage.getItem('auth') || 'null');
		return auth?.refreshToken ?? null;
	} catch {
		return null;
	}
};

/** The same for all tokens of one person, so a refreshed token does not change it. */
const getSessionUser = (): string | undefined => {
	try {
		const auth = JSON.parse(sessionStorage.getItem('auth') || 'null');
		return String(jwtDecode(auth.token).sub);
	} catch {
		return undefined;
	}
};

/** The visitor stays on the page as a guest; a page for signed-in people itself leads to the sign-in. */
const endSession = () => {
	sessionStorage.removeItem('auth');
	sessionStorage.removeItem('userProfile');
	// There a new sign-in may already be typed
	if (window.location.pathname !== '/login') {
		window.location.reload();
	}
};

let isRefreshing = false;
let refreshQueue: Array<{
	resolve: (token: string) => void;
	reject: (err: unknown) => void;
}> = [];

const processQueue = (token: string | null, error: unknown = null) => {
	for (const { resolve, reject } of refreshQueue) {
		if (token) {
			resolve(token);
		} else {
			reject(error);
		}
	}
	refreshQueue = [];
};

instance.interceptors.request.use((config) => {
	const token = getAuthToken();
	if (token) {
		config.headers.Authorization = `Bearer ${token}`;
	}
	config.sentBy = getSessionUser();
	return config;
});

instance.interceptors.response.use(
	(res) => res,
	async (err) => {
		const originalRequest = err.config;
		const isAuthEndpoint = originalRequest?.url?.includes('/auth/');

		if (err.response?.status !== 401 || isAuthEndpoint || originalRequest._retry) {
			return Promise.reject(err);
		}

		// Repeating it now would send one person's booking or payment as another
		if (originalRequest.sentBy !== getSessionUser()) return Promise.reject(err);

		const refreshToken = getRefreshToken();
		if (!refreshToken) {
			endSession();
			return Promise.reject(err);
		}

		if (isRefreshing) {
			return new Promise((resolve, reject) => {
				refreshQueue.push({
					resolve: (token: string) => {
						originalRequest.headers.Authorization = `Bearer ${token}`;
						resolve(instance(originalRequest));
					},
					reject,
				});
			});
		}

		isRefreshing = true;
		originalRequest._retry = true;

		try {
			const response = await axios.post<{ token: string; refreshToken: string }>(
				`${API_URL}/auth/refresh`,
				{ refreshToken },
				{ adapter: patientAdapter },
			);

			if (getRefreshToken() !== refreshToken) throw err;

			const { token: newToken, refreshToken: newRefreshToken } = response.data;

			const currentAuth = JSON.parse(sessionStorage.getItem('auth') || '{}');
			sessionStorage.setItem(
				'auth',
				JSON.stringify({ ...currentAuth, token: newToken, refreshToken: newRefreshToken }),
			);

			originalRequest.headers.Authorization = `Bearer ${newToken}`;
			processQueue(newToken);

			return instance(originalRequest);
		} catch (refreshError) {
			processQueue(null, refreshError);
			// The visitor has signed out or in again meanwhile: this answer is about the old session.
			// A server that is asleep or broken does not end the session either.
			if (getRefreshToken() !== refreshToken || !isRefusal(refreshError)) {
				return Promise.reject(refreshError);
			}
			endSession();
			return Promise.reject(refreshError);
		} finally {
			isRefreshing = false;
		}
	},
);

export default instance;
