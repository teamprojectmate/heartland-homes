import { combineReducers, configureStore, isAnyOf, type UnknownAction } from '@reduxjs/toolkit';
import accommodationsReducer from './slices/accommodationsSlice';
import authReducer, { logout, personLeft } from './slices/authSlice';
import bookingsReducer from './slices/bookingsSlice';
import paymentsReducer from './slices/paymentsSlice';
import userReducer from './slices/userSlice';

const reducer = combineReducers({
	auth: authReducer,
	bookings: bookingsReducer,
	payments: paymentsReducer,
	accommodations: accommodationsReducer,
	user: userReducer,
});

const isPersonGone = isAnyOf(logout.fulfilled, personLeft);

// The next person in this tab must not see the profile, bookings or payments of the previous one
const forgetfulReducer = (state: ReturnType<typeof reducer> | undefined, action: UnknownAction) =>
	reducer(isPersonGone(action) ? undefined : state, action);

export const store = configureStore({ reducer: forgetfulReducer });

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export default store;
