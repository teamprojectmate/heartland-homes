import axios, { CanceledError, type InternalAxiosRequestConfig } from 'axios';
import qs from 'qs';
import { API_URL } from './apiUrl';
import { patientAdapter } from './patientAdapter';
import { followOtherTabs, getMark, getToken, renewToken, waitForSession } from './session';

declare module 'axios' {
	interface InternalAxiosRequestConfig {
		/** The sign-in that was open when the request left. */
		sentBy?: string;
		isRepeated?: boolean;
	}
}

const instance = axios.create({
	baseURL: API_URL,
	adapter: patientAdapter,
	paramsSerializer: (params) => qs.stringify(params, { arrayFormat: 'repeat', allowDots: true }),
});

const getSignInId = () => getMark()?.signInId;
const isAuthRequest = (config: InternalAxiosRequestConfig) => config.url?.startsWith('/auth/');
const bearer = () => `Bearer ${getToken()}`;
const isFromOldSession = ({ sentBy }: InternalAxiosRequestConfig) =>
	sentBy !== undefined && sentBy !== getSignInId();

instance.interceptors.request.use(async (config) => {
	const signInId = getSignInId();
	if (followOtherTabs()) throw new CanceledError(undefined, undefined, config);

	// Sign-in and sign-out need no token: signing out has to work before the session is confirmed
	if (!isAuthRequest(config)) await waitForSession();

	config.sentBy = getSignInId();
	if (config.sentBy && signInId && config.sentBy !== signInId) {
		throw new CanceledError(undefined, undefined, config);
	}
	if (getToken()) config.headers.Authorization = bearer();
	return config;
});

instance.interceptors.response.use(
	(response) => {
		const { config } = response;
		// The session may end by itself while the person signs out: that is still a sign-out
		const isSignedOut = isAuthRequest(config) && !getMark();
		// Otherwise the answer belongs to a person who has signed out meanwhile
		if (isFromOldSession(config) && !isSignedOut) {
			throw new CanceledError(undefined, undefined, config);
		}
		return response;
	},
	async (err) => {
		const request: InternalAxiosRequestConfig | undefined = err.config;
		if (err.response?.status !== 401 || !request?.sentBy || request.isRepeated) throw err;

		// Another request may have brought a new token while this one was on its way
		if (request.headers.Authorization === bearer()) {
			await renewToken().catch((renewError: unknown) => {
				// «No answer» would mean that a booking or a payment may exist, but the API has refused it
				throw request.method === 'get' ? renewError : new Error('Session not renewed');
			});
		}

		// Repeating it now would send one person's booking or payment as another
		if (isFromOldSession(request)) throw err;

		request.isRepeated = true;
		return instance(request);
	},
);

export default instance;
