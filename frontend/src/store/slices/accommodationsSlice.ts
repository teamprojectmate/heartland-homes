import {
	createAsyncThunk,
	createSlice,
	isFulfilled,
	isPending,
	isRejected,
	type PayloadAction,
} from '@reduxjs/toolkit';
import * as accommodationService from '../../api/accommodations/accommodationService';
import type { Accommodation } from '../../types';
import { getApiErrorMessage } from '../../utils/accommodationPayload';
import type { SearchFilters } from '../../utils/accommodationSearch';

export type SearchQuery = { filters: SearchFilters; page: number; size: number };

export const loadAccommodations = createAsyncThunk(
	'accommodations/load',
	async ({ filters, page, size }: SearchQuery, { rejectWithValue, signal }) => {
		try {
			return await accommodationService.fetchAccommodations(
				{ ...filters, status: 'PERMITTED', page, size },
				signal,
			);
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to load accommodations'));
		}
	},
);

export const loadAdminAccommodations = createAsyncThunk(
	'accommodations/loadAdmin',
	async (
		{ page = 0, size = 10 }: { page?: number; size?: number },
		{ rejectWithValue, signal },
	) => {
		try {
			return await accommodationService.fetchAdminAccommodations(page, size, signal);
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to load accommodations (admin)'));
		}
	},
);

export const loadMyAccommodations = createAsyncThunk(
	'accommodations/loadMy',
	async (_: undefined, { rejectWithValue, signal }) => {
		try {
			const content = await accommodationService.fetchMyAccommodations(signal);
			return { content, totalPages: 1, totalElements: content.length };
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to load your accommodations'));
		}
	},
);

export const removeAccommodation = createAsyncThunk(
	'accommodations/remove',
	async (id: number, { rejectWithValue }) => {
		try {
			await accommodationService.deleteAccommodation(id);
			return id;
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to delete accommodation'));
		}
	},
);

export const updateAccommodationStatusAsync = createAsyncThunk(
	'accommodations/updateStatus',
	async ({ id, status }: { id: number; status: string }, { rejectWithValue }) => {
		try {
			const response = await accommodationService.updateAccommodationStatus(id, status);
			return { id, status: response.status };
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to update accommodation status'));
		}
	},
);

const listLoads = [loadAccommodations, loadAdminAccommodations, loadMyAccommodations] as const;

const initialState = {
	items: [] as Accommodation[],
	totalPages: 0,
	totalElements: 0,
	/** The search this list, its loading and its error belong to; null for the lists of other pages. */
	query: null as SearchQuery | null,
	/** Kept here so that a manager returns from the edit form to the same page. */
	adminPage: 0,
	/** The last request of the four pages that share this list. */
	requestId: null as string | null,
	loading: false,
	/** A failed load: stays on the page until the next try. */
	loadError: null as string | null,
	/** A failed action, such as a delete: shown over the page. */
	error: null as string | null,
};

const accommodationsSlice = createSlice({
	name: 'accommodations',
	initialState,
	reducers: {
		setAdminPage(state, action: PayloadAction<number>) {
			state.adminPage = action.payload;
		},
		clearAccommodationsError(state) {
			state.error = null;
		},
	},
	extraReducers: (builder) => {
		builder
			.addCase(removeAccommodation.pending, (s) => {
				s.error = null;
			})
			.addCase(updateAccommodationStatusAsync.pending, (s) => {
				s.error = null;
			})

			// Admin remove
			// Mutation failures (e.g. paid bookings, not the owner) must reach the user, not vanish
			.addCase(removeAccommodation.rejected, (s, { payload }) => {
				s.error = (payload as string) ?? null;
			})
			.addCase(updateAccommodationStatusAsync.rejected, (s, { payload }) => {
				s.error = (payload as string) ?? null;
			})
			.addCase(removeAccommodation.fulfilled, (s, { payload }) => {
				s.items = s.items.filter((acc) => acc.id !== payload);
			})

			// Admin update status
			.addCase(updateAccommodationStatusAsync.fulfilled, (state, action) => {
				const { id, status } = action.payload;
				const acc = state.items.find((item) => item.id === id);
				if (acc) acc.status = status;
			})

			.addMatcher(isPending(...listLoads), (s, action) => {
				s.requestId = action.meta.requestId;
				s.query = loadAccommodations.pending.match(action) ? action.meta.arg : null;
				s.loading = true;
				s.loadError = null;
			})
			.addMatcher(isFulfilled(...listLoads), (s, { payload }) => {
				s.loading = false;
				s.items = payload.content || [];
				s.totalPages = payload.totalPages || 0;
				s.totalElements = payload.totalElements || 0;
			})
			.addMatcher(isRejected(...listLoads), (s, { payload, meta }) => {
				// A cancelled request reports after the next one has started
				if (meta.requestId !== s.requestId) return;
				s.loading = false;
				// Null for a cancelled request: it did not fail, and the list is still the old one
				if (meta.aborted) s.query = null;
				s.loadError = (payload as string) ?? null;
			});
	},
});

export const { setAdminPage, clearAccommodationsError } = accommodationsSlice.actions;
export default accommodationsSlice.reducer;
