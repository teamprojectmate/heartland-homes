import { useCallback, useRef, useState } from 'react';
import type { PaginatedResponse } from '../types';
import { getApiErrorMessage } from '../utils/accommodationPayload';
import { useCancellableLoad } from './useCancellableLoad';
import { useHeadingFocus } from './useHeadingFocus';
import { useListAddress } from './useListAddress';
import { useRowActions } from './useRowActions';

/** Rows on a page of a manager's list. */
export const PAGE_SIZE = 10;

type Query<Status> = { page: number; status: Status | undefined };
type Loaded<Row> = { address: string; rows: Row[]; totalPages: number };
type Options<Row, Status> = {
	/** Must keep its identity between renders. */
	fetchPage: (
		query: Query<Status>,
		signal: AbortSignal,
	) => Promise<Pick<PaginatedResponse<Row>, 'content' | 'totalPages'>>;
	/** Keys of the "apiErrors" translations, when the API has not said what is wrong */
	failed: { load: string; action?: string; remove?: string };
	statuses?: readonly Status[];
};

/** One page of a list: what the address names, its loading, its error and its actions. */
export const useListPage = <Row extends { id: number }, Status extends string = never>({
	fetchPage,
	failed,
	statuses = [],
}: Options<Row, Status>) => {
	const { page, status, openPage, openStatus, openLastPage } = useListAddress(statuses);
	const { headingRef, goToHeading } = useHeadingFocus();
	const address = `${status ?? ''} ${page}`;

	const [loaded, setLoaded] = useState<Loaded<Row> | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const isReadingRef = useRef(false);

	const load = useCallback(() => {
		const controller = new AbortController();
		const { signal } = controller;
		isReadingRef.current = true;
		setLoadError(null);
		fetchPage({ page, status }, signal).then(
			({ content, totalPages }) => {
				if (signal.aborted) return;
				isReadingRef.current = false;
				// An old link, or a delete, can leave a page that the list no longer has
				if (page > 0 && content.length === 0) openLastPage(totalPages);
				else setLoaded({ address, rows: content, totalPages });
			},
			(err: unknown) => {
				if (signal.aborted) return;
				isReadingRef.current = false;
				// Rows that are open stay: only the second reading of them has failed
				setLoaded((now) => (now?.address === address && now.rows.length > 0 ? now : null));
				setLoadError(getApiErrorMessage(err, failed.load));
			},
		);
		return controller;
	}, [fetchPage, failed.load, page, status, address, openLastPage]);
	const reload = useCancellableLoad(load);

	const actions = useRowActions<Row>({
		opened: {
			address,
			isFiltered: Boolean(status),
			isLoading: () => isReadingRef.current,
			reload,
		},
		rows: loaded?.rows,
		changeRows: (change) => setLoaded((now) => now && { ...now, rows: change(now.rows) }),
		headingRef,
		failed,
	});

	const rows = loaded?.rows ?? [];
	const totalPages = loaded?.totalPages ?? 0;
	const isPageEmptied = rows.length === 0 && (page > 0 || totalPages > 1);

	return {
		rows,
		totalPages,
		page,
		status,
		isLoading: !loadError && (loaded?.address !== address || isPageEmptied),
		loadError: loaded ? null : loadError,
		/** The rows are shown, and may be old */
		reloadError: loaded ? loadError : null,
		...actions,
		/** «Try again»: the pressed button goes away, the heading takes the keyboard */
		retry: () => {
			reload();
			goToHeading();
		},
		openStatus,
		openPage: (next: number) => {
			openPage(next);
			goToHeading();
		},
		headingRef,
	};
};

export type ListPage<Row extends { id: number }, Status extends string> = ReturnType<
	typeof useListPage<Row, Status>
>;
