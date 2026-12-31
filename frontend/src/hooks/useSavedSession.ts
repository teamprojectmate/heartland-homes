import { useEffect } from 'react';
import { followSession } from '../api/session';
import { useAppDispatch } from '../store/hooks';
import {
	personLeft,
	sessionRestoring,
	sessionUnconfirmed,
	setUser,
} from '../store/slices/authSlice';

/** Signs the visitor in again after a reload, and shows on the page what happens to the session. */
export const useSavedSession = () => {
	const dispatch = useAppDispatch();

	useEffect(
		() =>
			followSession({
				restoring: () => dispatch(sessionRestoring()),
				confirmed: (user) => dispatch(setUser(user)),
				unconfirmed: (error) => dispatch(sessionUnconfirmed(error)),
				refused: () => dispatch(setUser(null)),
				left: () => dispatch(personLeft()),
			}),
		[dispatch],
	);
};
