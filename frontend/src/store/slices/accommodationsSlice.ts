import {
	createAsyncThunk,
	createSlice,
	isFulfilled,
	isPending,
	isRejected,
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

const listLoads = [loadAccommodations, loadMyAccommodations] as const;

const initialState = {
	items: [] as Accommodation[],
	totalPages: 0,
	totalElements: 0,
	/** The search this list, its loading and its error belong to; null for the lists of other pages. */
	query: null as SearchQuery | null,
	/** The last request of the three pages that share this list. */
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
		clearAccommodationsError(state) {
			state.error = null;
		},
	},
	extraReducers: (builder) => {
		builder
			.addCase(removeAccommodation.pending, (s) => {
				s.error = null;
			})

			// Mutation failures (e.g. paid bookings, not the owner) must reach the user, not vanish
			.addCase(removeAccommodation.rejected, (s, { payload }) => {
				s.error = (payload as string) ?? null;
			})
			.addCase(removeAccommodation.fulfilled, (s, { payload }) => {
				s.items = s.items.filter((acc) => acc.id !== payload);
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

export const { clearAccommodationsError } = accommodationsSlice.actions;
export default accommodationsSlice.reducer;
