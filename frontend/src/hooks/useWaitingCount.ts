import { useCallback, useState } from 'react';
import { useLocation, useOutletContext } from 'react-router-dom';
import { fetchAccommodations } from '../api/accommodations/accommodationService';
import { useCancellableLoad } from './useCancellableLoad';

/** How many listings wait for a manager. Without an answer there is no number, and no error. */
export const useWaitingCount = () => {
	const { pathname } = useLocation();
	const [count, setCount] = useState<number | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: another page is the reason to count again
	const load = useCallback(() => {
		const controller = new AbortController();
		const { signal } = controller;
		fetchAccommodations({ status: 'REQUIRES_VERIFICATION', size: 1 }, signal).then(
			({ totalElements }) => {
				if (!signal.aborted) setCount(totalElements);
			},
			() => {
				if (!signal.aborted) setCount(null);
			},
		);
		return controller;
	}, [pathname]);

	return { count, recount: useCancellableLoad(load) };
};

/** For a page under the tabs of a manager: counts again. Elsewhere there is nothing to count. */
export const useRecountWaiting = (): (() => void) => {
	const recount = useOutletContext<(() => void) | null>();
	return () => recount?.();
};
