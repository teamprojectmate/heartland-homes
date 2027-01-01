import { useCallback, useEffect, useRef } from 'react';

type Request = { abort: () => void };

/**
 * Runs `load` when the page opens and each time `load` changes, and cancels the request when it
 * changes again or the page closes. The returned function loads once more and drops the answer
 * that is still on its way. `load` may decide to send nothing.
 */
export const useCancellableLoad = (load: () => Request | undefined): (() => void) => {
	const requestRef = useRef<Request | undefined>(undefined);

	const run = useCallback(() => {
		requestRef.current?.abort();
		requestRef.current = load();
	}, [load]);

	useEffect(() => {
		run();
		return () => requestRef.current?.abort();
	}, [run]);

	return run;
};
