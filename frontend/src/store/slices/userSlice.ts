import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import {
	updateProfile as apiUpdateProfile,
	deleteUser,
	getAllUsers,
	getCurrentUser,
} from '../../api/user/userService';
import { getApiErrorMessage } from '../../utils/accommodationPayload';
import { normalizeRole } from '../../utils/roles';

const USERS_PAGE_SIZE = 10;

const savedProfile = sessionStorage.getItem('userProfile');

type UserState = {
	profile: Record<string, unknown> | null;
	items: Record<string, unknown>[];
	totalPages: number;
	/** The last request for people: an answer to another one is late and is dropped. */
	usersRequestId: string | null;
	usersLoading: boolean;
	/** A failed load of the list: stays on the page until the next try. */
	usersError: string | null;
	loading: boolean;
	/** A failed load of the profile: stays on the page until the next try. */
	loadError: string | null;
	/** A failed action: shown over the page. */
	error: string | null;
};

const initialState: UserState = {
	profile: savedProfile ? JSON.parse(savedProfile) : null,
	items: [],
	totalPages: 0,
	usersRequestId: null,
	usersLoading: false,
	usersError: null,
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
	async (page: number, { rejectWithValue }) => {
		try {
			const { content, totalPages } = await getAllUsers(page, USERS_PAGE_SIZE);

			const items = content.map((u: Record<string, unknown>) => {
				const role = normalizeRole(u.role || (Array.isArray(u.roles) ? u.roles[0] : null));
				return { ...u, role };
			});
			return { items, totalPages };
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
		// Other people's data does not stay in the store when the page is closed
		clearUsers: (state) => {
			state.items = [];
			state.totalPages = 0;
			state.usersRequestId = null;
			state.usersLoading = false;
			state.usersError = null;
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
			.addCase(fetchUsers.pending, (s, { meta }) => {
				s.usersRequestId = meta.requestId;
				s.usersLoading = true;
				s.usersError = null;
			})
			.addCase(fetchUsers.rejected, (s, { payload, meta }) => {
				if (meta.requestId !== s.usersRequestId) return;
				s.usersLoading = false;
				s.usersError = payload as string;
			})
			.addCase(fetchUsers.fulfilled, (s, { payload, meta }) => {
				if (meta.requestId !== s.usersRequestId) return;
				s.items = payload.items;
				s.totalPages = payload.totalPages;
				s.usersLoading = false;
			});
	},
});

export const { clearUserError, clearUsers } = userSlice.actions;
export default userSlice.reducer;
