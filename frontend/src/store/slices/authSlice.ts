import { createAsyncThunk, createSlice, isAnyOf, type PayloadAction } from '@reduxjs/toolkit';
import authService, { type DemoRole } from '../../api/auth/authService';
import { closeSession, getMark, openSession } from '../../api/session';
import type { User } from '../../types';
import { getApiErrorMessage, isConnectionMessage } from '../../utils/accommodationPayload';
import { normalizeRole } from '../../utils/roles';

/**
 * - `restoring`: the browser remembers a person, the server has not answered yet
 * - `unconfirmed`: it gave no clear answer; nobody is signed out because of that
 */
type SessionState = 'guest' | 'restoring' | 'signedIn' | 'unconfirmed';

/** Until the server answers, only the id, the role and the demo mark are known. */
type SignedInUser = Partial<Omit<User, 'id' | 'cleanRole'>> & { id: number; cleanRole?: string };

type AuthState = {
	session: SessionState;
	/** Why the session is `unconfirmed`. */
	sessionError: string;
	user: SignedInUser | null;
	isSigningOut: boolean;
	signOutError: string;
	// The form of sign-in or registration
	isError: boolean;
	isSuccess: boolean;
	isLoading: boolean;
	message: string;
};

export const DEMO_SIGN_IN_FAILED = 'Demo sign-in failed';
const SESSION_NOT_CHECKED = 'Session not checked';
const SIGN_OUT_FAILED = 'Sign-out failed';

const withCleanRole = (user: SignedInUser): SignedInUser => ({
	...user,
	cleanRole: normalizeRole(user.cleanRole ?? user.role ?? user.roles?.[0]),
});

const getInitialState = (): AuthState => {
	const mark = getMark();
	return {
		session: mark ? 'restoring' : 'guest',
		sessionError: '',
		user: mark && withCleanRole({ id: mark.userId, role: mark.role, isDemo: mark.isDemo }),
		isSigningOut: false,
		signOutError: '',
		isError: false,
		isSuccess: false,
		isLoading: false,
		message: '',
	};
};

/** The server may have its own text for a failure, but only these ones say what to do next. */
const connectionMessageOr = (err: unknown, fallback: string): string => {
	const message = getApiErrorMessage(err, fallback);
	return isConnectionMessage(message) ? message : fallback;
};

export const login = createAsyncThunk(
	'auth/login',
	async (credentials: { email: string; password: string }, { rejectWithValue }) => {
		try {
			const { token, user } = await authService.login(credentials);
			openSession(token, user);
			return user;
		} catch (err: unknown) {
			return rejectWithValue(getApiErrorMessage(err, 'Invalid email or password'));
		}
	},
);

export const demoLogin = createAsyncThunk(
	'auth/demoLogin',
	async (role: DemoRole, { rejectWithValue }) => {
		try {
			const { token, user } = await authService.demoLogin(role);
			openSession(token, user);
			return user;
		} catch (err: unknown) {
			return rejectWithValue(connectionMessageOr(err, DEMO_SIGN_IN_FAILED));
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

/**
 * Only the server can end the session: the page cannot delete its cookie. Without an answer the
 * person stays signed in, or the next one at this computer would be signed in instead of them.
 */
export const logout = createAsyncThunk('auth/logout', async (_: undefined, { rejectWithValue }) => {
	const signInId = getMark()?.signInId;
	try {
		await authService.logout();
		closeSession();
	} catch (err: unknown) {
		// The session has ended or changed meanwhile: there is nothing to report
		if (getMark()?.signInId !== signInId) return rejectWithValue('');
		return rejectWithValue(connectionMessageOr(err, SIGN_OUT_FAILED));
	}
});

const showSignedIn = (s: AuthState, user: SignedInUser) => {
	s.user = withCleanRole(user);
	s.session = 'signedIn';
	s.sessionError = '';
};

const authSlice = createSlice({
	name: 'auth',
	initialState: getInitialState,
	reducers: {
		reset: (s) => {
			s.isLoading = false;
			s.isSuccess = false;
			s.isError = false;
			s.message = '';
		},
		setUser: (s, { payload }: PayloadAction<SignedInUser | null>) => {
			if (payload) return showSignedIn(s, payload);
			s.user = null;
			s.session = 'guest';
		},
		sessionRestoring: (s) => {
			s.session = 'restoring';
		},
		sessionUnconfirmed: {
			reducer: (s, { payload }: PayloadAction<string>) => {
				s.session = 'unconfirmed';
				s.sessionError = payload;
			},
			prepare: (err: unknown) => ({ payload: connectionMessageOr(err, SESSION_NOT_CHECKED) }),
		},
		/** The whole store forgets the person, see `store.ts`. */
		personLeft: getInitialState,
		clearSignOutError: (s) => {
			s.signOutError = '';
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
			.addCase(logout.pending, (s) => {
				s.isSigningOut = true;
				s.signOutError = '';
			})
			.addCase(logout.fulfilled, getInitialState)
			.addCase(logout.rejected, (s, { payload }) => {
				s.isSigningOut = false;
				s.signOutError = (payload as string | undefined) ?? SIGN_OUT_FAILED;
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
				showSignedIn(s, payload);
			})
			.addMatcher(isAnyOf(login.rejected, demoLogin.rejected), (s, { payload, error }) => {
				s.isLoading = false;
				s.isError = true;
				s.message = (payload as string) || error?.message || 'Invalid email or password';
			});
	},
});

export const {
	reset,
	setUser,
	sessionRestoring,
	sessionUnconfirmed,
	personLeft,
	clearSignOutError,
} = authSlice.actions;

/** Also before the server has confirmed it: the header and the buttons stay as they were. */
export const selectIsSignedIn = ({ auth }: { auth: AuthState }): boolean =>
	auth.session !== 'guest';

export default authSlice.reducer;
