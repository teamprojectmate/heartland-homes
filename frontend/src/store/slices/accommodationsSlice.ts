import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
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

const initialState = {
	items: [] as Accommodation[],
	totalPages: 0,
	totalElements: 0,
	/** The search this list, its loading and its error belong to. */
	query: null as SearchQuery | null,
	/** The last request of the two pages that share this list. */
	requestId: null as string | null,
	loading: false,
	/** A failed load: stays on the page until the next try. */
	loadError: null as string | null,
};

const accommodationsSlice = createSlice({
	name: 'accommodations',
	initialState,
	reducers: {},
	extraReducers: (builder) => {
		builder
			.addCase(loadAccommodations.pending, (s, { meta }) => {
				s.requestId = meta.requestId;
				s.query = meta.arg;
				s.loading = true;
				s.loadError = null;
			})
			.addCase(loadAccommodations.fulfilled, (s, { payload }) => {
				s.loading = false;
				s.items = payload.content || [];
				s.totalPages = payload.totalPages || 0;
				s.totalElements = payload.totalElements || 0;
			})
			.addCase(loadAccommodations.rejected, (s, { payload, meta }) => {
				// A cancelled request reports after the next one has started
				if (meta.requestId !== s.requestId) return;
				s.loading = false;
				// Null for a cancelled request: it did not fail, and the list is still the old one
				if (meta.aborted) s.query = null;
				s.loadError = (payload as string) ?? null;
			});
	},
});

export default accommodationsSlice.reducer;
