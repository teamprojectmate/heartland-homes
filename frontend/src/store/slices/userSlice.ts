import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { updateProfile as apiUpdateProfile, getCurrentUser } from '../../api/user/userService';
import { getApiErrorMessage } from '../../utils/accommodationPayload';

type UserState = {
	profile: Record<string, unknown> | null;
	loading: boolean;
	/** A failed load of the profile: stays on the page until the next try. */
	loadError: string | null;
	/** A failed action: shown over the page. */
	error: string | null;
};

const initialState: UserState = {
	profile: null,
	loading: false,
	loadError: null,
	error: null,
};

export const fetchProfile = createAsyncThunk(
	'user/fetchProfile',
	async (_: undefined, { rejectWithValue }) => {
		try {
			return await getCurrentUser();
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to load profile'));
		}
	},
);

export const updateProfile = createAsyncThunk(
	'user/updateProfile',
	async (userData: Record<string, unknown>, { rejectWithValue }) => {
		try {
			return await apiUpdateProfile(userData);
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to update profile'));
		}
	},
);

const userSlice = createSlice({
	name: 'user',
	initialState,
	reducers: {
		clearUserError: (state) => {
			state.error = null;
		},
	},
	extraReducers: (builder) => {
		builder
			.addCase(fetchProfile.fulfilled, (s, { payload }) => {
				s.profile = payload;
				s.loading = false;
			})
			.addCase(fetchProfile.pending, (s) => {
				s.loading = true;
				s.loadError = null;
			})
			.addCase(fetchProfile.rejected, (s, { payload }) => {
				s.loading = false;
				s.loadError = payload as string;
			})
			.addCase(updateProfile.pending, (s) => {
				s.error = null;
			})
			.addCase(updateProfile.rejected, (s, { payload }) => {
				s.error = payload as string;
			});
	},
});

export const { clearUserError } = userSlice.actions;
export default userSlice.reducer;
