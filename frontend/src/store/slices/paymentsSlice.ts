import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { createPayment as createPaymentService } from '../../api/payments/paymentService';
import { getApiErrorMessage, MAY_BE_DONE } from '../../utils/accommodationPayload';

type PaymentsState = {
	createStatus: string;
	/** A failed action: shown over the page. */
	error: string | null;
};

const initialState: PaymentsState = {
	createStatus: 'idle',
	error: null,
};

/** Card data may be typed only on the page of Stripe. */
const STRIPE_PAGE = 'https://checkout.stripe.com/';

/** Opens the Stripe page of a booking and returns its address. */
export const createPayment = createAsyncThunk(
	'payments/createPayment',
	async (bookingId: number, { rejectWithValue }) => {
		try {
			const { sessionUrl } = await createPaymentService(bookingId);
			if (!sessionUrl?.startsWith(STRIPE_PAGE)) {
				return rejectWithValue('Payment service temporarily unavailable');
			}
			return sessionUrl;
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to create payment', MAY_BE_DONE));
		}
	},
);

const paymentsSlice = createSlice({
	name: 'payments',
	initialState,
	reducers: {
		clearPaymentsError: (state) => {
			state.error = null;
		},
	},
	extraReducers: (builder) => {
		builder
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
			});
	},
});

export const { clearPaymentsError } = paymentsSlice.actions;
export default paymentsSlice.reducer;
