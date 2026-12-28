import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import {
	updateProfile as apiUpdateProfile,
	deleteUser,
	getAllUsers,
	getCurrentUser,
} from '../../api/user/userService';
import { getApiErrorMessage } from '../../utils/accommodationPayload';
import { normalizeRole } from '../../utils/roles';

const savedProfile = sessionStorage.getItem('userProfile');

type UserState = {
	profile: Record<string, unknown> | null;
	items: Record<string, unknown>[];
	loading: boolean;
	/** A failed load: stays on the page until the next try. */
	loadError: string | null;
	/** A failed action: shown over the page. */
	error: string | null;
};

const initialState: UserState = {
	profile: savedProfile ? JSON.parse(savedProfile) : null,
	items: [],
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

export const fetchUsers = createAsyncThunk(
	'user/fetchUsers',
	async (_: undefined, { rejectWithValue }) => {
		try {
			const users = await getAllUsers();

			return users.map((u: Record<string, unknown>) => {
				const role = normalizeRole(u.role || (Array.isArray(u.roles) ? u.roles[0] : null));
				return { ...u, role };
			});
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to load users'));
		}
	},
);

export const removeUser = createAsyncThunk(
	'user/removeUser',
	async (id: number, { rejectWithValue }) => {
		try {
			await deleteUser(id);
			return id;
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Failed to delete user'));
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
			// PROFILE
			.addCase(fetchProfile.fulfilled, (s, { payload }) => {
				s.profile = payload;
				sessionStorage.setItem('userProfile', JSON.stringify(payload));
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
			})

			// USERS
			.addCase(fetchUsers.pending, (s) => {
				s.loading = true;
				s.loadError = null;
			})
			.addCase(fetchUsers.rejected, (s, { payload }) => {
				s.loading = false;
				s.loadError = payload as string;
			})
			.addCase(fetchUsers.fulfilled, (s, { payload }) => {
				s.items = payload;
				s.loading = false;
			})

			// REMOVE USER
			.addCase(removeUser.fulfilled, (s, { payload }) => {
				s.items = s.items.filter((u) => u.id !== payload);
			});
	},
});

export const { clearUserError } = userSlice.actions;
export default userSlice.reducer;
