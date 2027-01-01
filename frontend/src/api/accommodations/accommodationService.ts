import type { Accommodation, AccommodationStatus, PaginatedResponse } from '../../types';
import type { ListingPayload } from '../../utils/listingForm';
import api from '../axios';

export const fetchAccommodations = async (
	params: Record<string, unknown> = {},
	signal?: AbortSignal,
): Promise<PaginatedResponse<Accommodation>> => {
	const cleanedParams = Object.fromEntries(
		Object.entries(params).filter(
			([, value]) =>
				value != null &&
				value !== '' &&
				!(typeof value === 'object' && Object.keys(value as object).length === 0),
		),
	);
	const response = await api.get<PaginatedResponse<Accommodation>>('/accommodations/search', {
		params: cleanedParams,
		signal,
	});
	return response.data;
};

export const getAccommodationById = async (id: number | string): Promise<Accommodation> => {
	const response = await api.get<Accommodation>(`/accommodations/${id}`);
	return response.data;
};

export const createAccommodation = async (data: ListingPayload): Promise<Accommodation> => {
	const response = await api.post<Accommodation>('/accommodations', data);
	return response.data;
};

export const updateAccommodation = async (
	id: number,
	data: ListingPayload,
): Promise<Accommodation> => {
	const response = await api.put<Accommodation>(`/accommodations/${id}`, data);
	return response.data;
};

type OwnListings = Pick<PaginatedResponse<Accommodation>, 'content' | 'totalPages'>;

/** The page can be published some minutes before the API, and the old API sends all at once. */
export const fetchMyAccommodations = async (
	{ page, size }: { page: number; size: number },
	signal?: AbortSignal,
): Promise<OwnListings> => {
	const { data } = await api.get<OwnListings | Accommodation[]>('/accommodations/me', {
		params: { page, size },
		signal,
	});
	if (!Array.isArray(data)) return data;
	return {
		content: data.slice(page * size, (page + 1) * size),
		totalPages: Math.ceil(data.length / size),
	};
};

export const deleteAccommodation = async (id: number): Promise<void> => {
	await api.delete(`/accommodations/${id}`);
};

/** `updatedAt` is the version the manager has seen: the API answers 409 when it is not the saved one. */
export const updateAccommodationStatus = async (
	{ id, updatedAt }: Pick<Accommodation, 'id' | 'updatedAt'>,
	status: AccommodationStatus,
): Promise<Accommodation> => {
	const response = await api.patch<Accommodation>(`/accommodations/${id}/status`, {
		status,
		updatedAt,
	});
	return response.data;
};

export const getBookedDates = async (
	accommodationId: number,
): Promise<{ checkInDate: string; checkOutDate: string }[]> => {
	const response = await api.get<{ checkInDate: string; checkOutDate: string }[]>(
		`/accommodations/${accommodationId}/booked-dates`,
	);
	return response.data;
};
