import { useCallback, useEffect, useRef, useState } from 'react';

type Id = number | string | undefined;

/** Loads the record of the current address. `fetchById` must keep its identity between renders. */
export const useLoadById = <T>(fetchById: (id: number | string) => Promise<T>, id: Id) => {
	const [data, setData] = useState<T | null>(null);
	const [loading, setLoading] = useState(true);
	// Kept untranslated: a language switch must not load the page again
	const [error, setError] = useState<unknown>(null);

	const lastLoadRef = useRef(0);
	const load = useCallback(() => {
		if (!id) {
			setLoading(false);
			return;
		}
		lastLoadRef.current += 1;
		const loadNumber = lastLoadRef.current;
		// A late answer must not replace the page of another address
		const isCurrent = () => loadNumber === lastLoadRef.current;
		setLoading(true);
		setError(null);

		fetchById(id)
			.then((answer) => {
				if (isCurrent()) setData(answer);
			})
			.catch((err: unknown) => {
				if (isCurrent()) setError(err);
			})
			.finally(() => {
				if (isCurrent()) setLoading(false);
			});
	}, [fetchById, id]);

	useEffect(load, [load]);

	return { data, setData, loading, error, load };
};

/** Holds the id while its page is open: an action answered later must not move the visitor. */
export const useOpenId = (id: Id) => {
	const openIdRef = useRef<Id>(undefined);
	useEffect(() => {
		openIdRef.current = id;
		return () => {
			openIdRef.current = undefined;
		};
	}, [id]);
	return openIdRef;
};
