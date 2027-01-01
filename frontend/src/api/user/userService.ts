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
	const { data } = await api.get<PaginatedResponse<User>>('/users', { params, signal });
	return data;
};

export const deleteUser = async (id: number): Promise<void> => {
	await api.delete(`/users/${id}`);
};
