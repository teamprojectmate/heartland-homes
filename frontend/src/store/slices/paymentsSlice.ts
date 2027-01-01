import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import {
	createPayment as createPaymentService,
	fetchPaymentsByUser as fetchPaymentsByUserService,
	getAllPaymentsService,
} from '../../api/payments/paymentService';
import { getApiErrorMessage, MAY_BE_DONE } from '../../utils/accommodationPayload';

type PaymentsState = {
	payments: Record<string, unknown>[];
	totalPages: number;
	createStatus: string;
	fetchStatus: string;
	/** The last load: a late answer to an earlier one must not replace its page. */
	requestId: string | null;
	/** A failed load: stays on the page until the next try. */
	loadError: string | null;
	/** A failed action: shown over the page. */
	error: string | null;
};

const initialState: PaymentsState = {
	payments: [],
	totalPages: 1,
	createStatus: 'idle',
	fetchStatus: 'idle',
	requestId: null,
	loadError: null,
	error: null,
};

/** Card data may be typed only on the page of Stripe. */
const STRIPE_PAGE = 'https://checkout.stripe.com/';

/** Opens the Stripe page of a booking and returns its address. */
export const createPayment = createAsyncThunk(
	'payments/createPayment',
	async (
		{ bookingId, paymentType = 'PAYMENT' }: { bookingId: number; paymentType?: string },
		{ rejectWithValue },
	) => {
		try {
			const { sessionUrl } = await createPaymentService(bookingId, paymentType);
			if (!sessionUrl?.startsWith(STRIPE_PAGE)) {
				return rejectWithValue('Payment service temporarily unavailable');
			}
			return sessionUrl;
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to create payment', MAY_BE_DONE));
		}
	},
);

//  Fetch payments by user
export const fetchPaymentsByUser = createAsyncThunk(
	'payments/fetchByUser',
	async (
		{ userId, pageable }: { userId: number; pageable: Record<string, unknown> },
		{ rejectWithValue },
	) => {
		try {
			const response = await fetchPaymentsByUserService(userId, pageable);
			return response;
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to fetch payments'));
		}
	},
);

//  Fetch all payments (admin)
export const fetchAllPayments = createAsyncThunk(
	'payments/fetchAll',
	// biome-ignore lint/suspicious/noConfusingVoidType: RTK requires void for optional thunk args
	async (params: Record<string, unknown> | void, { rejectWithValue }) => {
		try {
			const response = await getAllPaymentsService(params || {});
			return response;
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to fetch all payments'));
		}
	},
);

const paymentsSlice = createSlice({
	name: 'payments',
	initialState,
	reducers: {
		resetPaymentsList: (state) => {
			state.payments = [];
			state.totalPages = 1;
			state.fetchStatus = 'idle';
			state.requestId = null;
			state.loadError = null;
		},
		clearPaymentsError: (state) => {
			state.error = null;
		},
	},
	extraReducers: (builder) => {
		builder
			// createPayment
			.addCase(createPayment.pending, (state) => {
				state.createStatus = 'loading';
				state.error = null;
			})
			.addCase(createPayment.fulfilled, (state) => {
				state.createStatus = 'succeeded';
			})
			.addCase(createPayment.rejected, (state, action) => {
				state.createStatus = 'failed';
				state.error = action.payload as string;
			})

			// fetchPaymentsByUser
			.addCase(fetchPaymentsByUser.pending, (state, action) => {
				state.fetchStatus = 'loading';
				state.requestId = action.meta.requestId;
				state.loadError = null;
			})
			.addCase(fetchPaymentsByUser.fulfilled, (state, action) => {
				if (state.requestId !== action.meta.requestId) return;
				state.fetchStatus = 'succeeded';
				state.payments = action.payload.content || [];
				state.totalPages = action.payload.totalPages || 1;
			})
			.addCase(fetchPaymentsByUser.rejected, (state, action) => {
				if (state.requestId !== action.meta.requestId) return;
				state.fetchStatus = 'failed';
				state.loadError = action.payload as string;
			})

			// fetchAllPayments (admin)
			.addCase(fetchAllPayments.pending, (state, action) => {
				state.fetchStatus = 'loading';
				state.requestId = action.meta.requestId;
				state.loadError = null;
			})
			.addCase(fetchAllPayments.fulfilled, (state, action) => {
				if (state.requestId !== action.meta.requestId) return;
				state.fetchStatus = 'succeeded';
				state.payments = action.payload.content || [];
				state.totalPages = action.payload.totalPages || 1;
			})
			.addCase(fetchAllPayments.rejected, (state, action) => {
				if (state.requestId !== action.meta.requestId) return;
				state.fetchStatus = 'failed';
				state.loadError = action.payload as string;
			});
	},
});

export const { resetPaymentsList, clearPaymentsError } = paymentsSlice.actions;
export default paymentsSlice.reducer;
