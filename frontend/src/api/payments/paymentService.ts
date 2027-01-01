import type { PaginatedResponse, Payment } from '../../types';
import api from '../axios';

export const createPayment = async (
	bookingId: number,
	paymentType = 'PAYMENT',
): Promise<Payment> => {
	const response = await api.post<Payment>('/payments', { bookingId, paymentType });
	return response.data;
};

export const fetchPaymentsByUser = async (
	userId: number,
	pageable: Record<string, unknown>,
): Promise<PaginatedResponse<Payment>> => {
	const response = await api.get<PaginatedResponse<Payment>>('/payments', {
		params: { userId, ...pageable },
	});
	return response.data;
};

/** The server asks Stripe about the money and records what it hears. */
export const checkPayment = async (bookingId: number): Promise<Payment> => {
	const response = await api.post<Payment>('/payments/check', { bookingId });
	return response.data;
};

export const getAllPaymentsService = async (
	params: Record<string, unknown>,
	signal?: AbortSignal,
): Promise<PaginatedResponse<Payment>> => {
	const response = await api.get<PaginatedResponse<Payment>>('/payments', { params, signal });
	return response.data;
};

export default {
	createPayment,
	fetchPaymentsByUser,
	checkPayment,
	getAllPaymentsService,
};
