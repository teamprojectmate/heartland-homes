import { createAsyncThunk, createSlice, isAnyOf } from '@reduxjs/toolkit';
import authService, { type DemoRole } from '../../api/auth/authService';
import { getApiErrorMessage, isConnectionMessage } from '../../utils/accommodationPayload';
import { normalizeRole } from '../../utils/roles';

const safeParse = (key: string) => {
	try {
		return JSON.parse(sessionStorage.getItem(key) || 'null');
	} catch {
		sessionStorage.removeItem(key);
		return null;
	}
};

const savedAuth = safeParse('auth');
const savedProfile = safeParse('userProfile');

let initialUser = null;
if (savedAuth?.token) {
	initialUser = { token: savedAuth.token, ...savedProfile };

	const rawRole = Array.isArray(initialUser.roles) ? initialUser.roles[0] : initialUser.role;
	initialUser.cleanRole = normalizeRole(rawRole);
}

const initialState = {
	user: initialUser,
	isAuthenticated: !!initialUser,
	isError: false,
	isSuccess: false,
	isLoading: !!savedAuth?.token,
	message: '',
};

export const DEMO_SIGN_IN_FAILED = 'Demo sign-in failed';

type Tokens = Awaited<ReturnType<typeof authService.login>>;

const openSession = async ({ token, refreshToken }: Tokens) => {
	// Save tokens so getProfile() and interceptor can use them
	sessionStorage.setItem('auth', JSON.stringify({ token, refreshToken }));

	const profile = await authService.getProfile();

	const rawRole = profile.role || (profile.roles?.[0] ?? null);
	const cleanRole = normalizeRole(rawRole);

	sessionStorage.setItem('userProfile', JSON.stringify(profile));

	return { token, refreshToken, ...profile, cleanRole };
};

const forgetSession = () => {
	sessionStorage.removeItem('auth');
	sessionStorage.removeItem('userProfile');
};

export const login = createAsyncThunk(
	'auth/login',
	async (credentials: { email: string; password: string }, { rejectWithValue }) => {
		try {
			return await openSession(await authService.login(credentials));
		} catch (err: unknown) {
			forgetSession();
			return rejectWithValue(getApiErrorMessage(err, 'Invalid email or password'));
		}
	},
);

export const demoLogin = createAsyncThunk(
	'auth/demoLogin',
	async (role: DemoRole, { rejectWithValue }) => {
		try {
			return await openSession(await authService.demoLogin(role));
		} catch (err: unknown) {
			forgetSession();
			const message = getApiErrorMessage(err, DEMO_SIGN_IN_FAILED);
			return rejectWithValue(isConnectionMessage(message) ? message : DEMO_SIGN_IN_FAILED);
		}
	},
);

export const register = createAsyncThunk(
	'auth/register',
	async (userData: Record<string, unknown>, { rejectWithValue }) => {
		try {
			return await authService.register(userData);
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Registration failed'));
		}
	},
);

export const logout = createAsyncThunk('auth/logout', async () => {
	// Await so the server revokes the refresh token and storage is cleared before state says "logged out"
	await authService.logout();
});

const authSlice = createSlice({
	name: 'auth',
	initialState,
	reducers: {
		reset: (s) => {
			s.isLoading = false;
			s.isSuccess = false;
			s.isError = false;
			s.message = '';
		},
		setUser: (s, { payload }) => {
			s.user = payload;
			s.isAuthenticated = !!payload;
			s.isLoading = false;
		},
	},
	extraReducers: (builder) => {
		builder
			.addCase(register.pending, (s) => {
				s.isLoading = true;
				s.isError = false;
				s.isSuccess = false;
			})
			.addCase(register.fulfilled, (s) => {
				s.isLoading = false;
				s.isSuccess = true;
				s.message = 'Registration successful! Please sign in.';
			})
			.addCase(register.rejected, (s, { payload }) => {
				s.isLoading = false;
				s.isError = true;
				s.message = (payload as string) || 'Registration failed';
			})
			.addCase(logout.fulfilled, (s) => {
				s.isLoading = false;
				s.user = null;
				s.isAuthenticated = false;
			})
			.addMatcher(isAnyOf(login.pending, demoLogin.pending), (s) => {
				s.isLoading = true;
				s.isError = false;
				s.isSuccess = false;
				s.message = '';
			})
			.addMatcher(isAnyOf(login.fulfilled, demoLogin.fulfilled), (s, { payload }) => {
				s.isLoading = false;
				s.isSuccess = true;
				s.user = payload;
				s.isAuthenticated = !!payload;
			})
			.addMatcher(isAnyOf(login.rejected, demoLogin.rejected), (s, { payload, error }) => {
				s.isLoading = false;
				s.isError = true;
				s.message = (payload as string) || error?.message || 'Invalid email or password';
				s.user = null;
				s.isAuthenticated = false;
			});
	},
});

export const { reset, setUser } = authSlice.actions;
export default authSlice.reducer;
