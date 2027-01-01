import type { PaginatedResponse, User } from '../../types';
import api from '../axios';

export const getCurrentUser = async (): Promise<User> => {
	const { data } = await api.get<User>('/users/me');
	return data;
};

export const updateProfile = async (userData: Record<string, unknown>): Promise<User> => {
	const { data } = await api.put<User>('/users/me', userData);
	return data;
};

export const getAllUsers = async (
	params: { page: number; size: number },
	signal?: AbortSignal,
): Promise<PaginatedResponse<User>> => {
	const { data } = await api.get<User[] | PaginatedResponse<User>>('/users', {
		params,
		signal,
	});
	// During a deploy the old API still sends all people at once, without pages
	return Array.isArray(data)
		? { content: data, page: 0, size: data.length, totalElements: data.length, totalPages: 1 }
		: data;
};

export const deleteUser = async (id: number): Promise<void> => {
	await api.delete(`/users/${id}`);
};
