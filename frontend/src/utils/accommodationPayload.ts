import { AxiosError } from 'axios';
import { isNoAnswer, OFFLINE_ERROR_CODE } from '../api/patientAdapter';

// Keys of the "apiErrors" translations
const NO_INTERNET = 'No internet connection';
const SERVER_NOT_ANSWERING = 'The server is not answering';
/** For a booking or a payment: the server may have done it before the answer got lost. */
export const MAY_BE_DONE = 'No answer, the booking may exist';

export const isConnectionMessage = (message: string): boolean =>
	[NO_INTERNET, SERVER_NOT_ANSWERING].includes(message);

/**
 * Parse comma-separated amenities string into a trimmed array.
 */
export const parseAmenities = (amenities: string): string[] =>
	amenities
		.split(',')
		.map((a) => a.trim())
		.filter(Boolean);

/**
 * Extract API error message from Axios-style error.
 */
export const getApiErrorMessage = (
	err: unknown,
	fallback: string,
	noAnswerMessage = SERVER_NOT_ANSWERING,
): string => {
	const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
	if (message) return message;
	if (err instanceof AxiosError && err.code === OFFLINE_ERROR_CODE) return NO_INTERNET;
	return isNoAnswer(err) ? noAnswerMessage : fallback;
};
