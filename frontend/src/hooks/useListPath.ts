import { useLocation } from 'react-router-dom';

type ListState = { list: string };

/** For a link from a list: `state` that brings its page and filter to the next page. */
export const useListState = (): ListState => {
	const { pathname, search } = useLocation();
	return { list: pathname + search };
};

/** The list this page was opened from, with its page and filter. */
export const useListPath = (fallback: string): string => {
	const state = useLocation().state as Partial<ListState> | null;
	return state?.list ?? fallback;
};
