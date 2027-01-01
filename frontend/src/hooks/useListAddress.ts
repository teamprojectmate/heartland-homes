import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

// The API refuses longer numbers
const PAGE = /^[1-9]\d{0,3}$/;

type ListAddress<Status> = {
	page: number;
	status: Status | undefined;
	openPage: (next: number) => void;
	openStatus: (next: string) => void;
	/** For a page past the end: «Back» must not return to it. */
	openLastPage: (totalPages: number) => void;
};

/**
 * The page and the status of a list live in the address, `?status=PAID&page=2`, so that a reload,
 * «Back» and a copied link open the same list. In the code pages start from 0, as in the API.
 */
export const useListAddress = <Status extends string>(
	statuses: readonly Status[],
): ListAddress<Status> => {
	const [params, setParams] = useSearchParams();

	const pageText = params.get('page') ?? '';
	const page = PAGE.test(pageText) ? Number(pageText) - 1 : 0;
	const status = statuses.find((known) => known === params.get('status'));

	const openPage = useCallback(
		(next: number, options?: { replace: boolean }) =>
			setParams((now) => {
				const changed = new URLSearchParams(now);
				if (next > 0) changed.set('page', String(next + 1));
				else changed.delete('page');
				return changed;
			}, options),
		[setParams],
	);

	const openStatus = useCallback(
		(next: string) =>
			setParams((now) => {
				const changed = new URLSearchParams(now);
				changed.delete('page');
				if (next) changed.set('status', next);
				else changed.delete('status');
				return changed;
			}),
		[setParams],
	);

	const openLastPage = useCallback(
		(totalPages: number) =>
			openPage(Math.max(Math.min(page, totalPages) - 1, 0), { replace: true }),
		[openPage, page],
	);

	return { page, status, openPage, openStatus, openLastPage };
};
