import { useLocation } from 'react-router-dom';

const SIGN_IN_PAGES = ['/login', '/register'];

/**
 * The state for a link to sign-in or registration: it tells where to return afterwards.
 * Between these two pages the first address is kept.
 */
export const useSignInState = (): unknown => {
	const { pathname, search, state } = useLocation();
	return SIGN_IN_PAGES.includes(pathname) ? state : { from: { pathname, search } };
};
