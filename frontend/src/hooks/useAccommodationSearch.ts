import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { loadAccommodations } from '../store/slices/accommodationsSlice';
import type { Accommodation } from '../types';
import {
	readSearch,
	type SearchFilters,
	searchPath,
	writeSearch,
} from '../utils/accommodationSearch';
import { useCancellableLoad } from './useCancellableLoad';

const PAGE_SIZE = 10;

/** The address is the only owner of the filters and the page; the store keeps only the answer. */
export const useAccommodationSearch = () => {
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const [params, setParams] = useSearchParams();
	const { filters: inAddress, page } = readSearch(params);
	// The same filters stay the same object, otherwise every render would ask the API again
	const filtersKey = JSON.stringify(inAddress);
	const filters = useMemo<SearchFilters>(() => JSON.parse(filtersKey), [filtersKey]);
	const answer = useAppSelector((state) => state.accommodations);

	const query = useMemo(() => ({ filters, page: page - 1, size: PAGE_SIZE }), [filters, page]);
	const load = useCallback(() => dispatch(loadAccommodations(query)), [dispatch, query]);
	const reload = useCancellableLoad(load);

	// Before this search is sent, the store holds another list or its error
	const isOurs = answer.query === query;
	const loadError = isOurs ? answer.loadError : null;
	const isAnswered = isOurs && !answer.loading && !loadError;
	const isPastTheEnd = isAnswered && answer.totalPages > 0 && page > answer.totalPages;

	const correctPage = isPastTheEnd ? answer.totalPages : page;
	const address = params.toString();
	const correctAddress = writeSearch({ filters, page: correctPage }, params).toString();
	useEffect(() => {
		if (address !== correctAddress) setParams(correctAddress, { replace: true });
	}, [address, correctAddress, setParams]);

	const loading = !loadError && (!isAnswered || isPastTheEnd);

	// The map keeps its pins while the next page loads, otherwise it would disappear each time
	const [mapItems, setMapItems] = useState<Accommodation[]>([]);
	useEffect(() => {
		if (!loading) setMapItems(loadError ? [] : answer.items);
	}, [loading, loadError, answer.items]);

	const applyFilters = (next: SearchFilters) => {
		const path = searchPath(next);
		// The same search again must not add a step to the history
		navigate(path, { replace: path === searchPath(filters) && page === 1 });
	};
	const openPage = (next: number) => setParams(writeSearch({ filters, page: next }, params));

	return {
		filters,
		page,
		items: answer.items,
		mapItems,
		totalPages: answer.totalPages,
		total: answer.totalElements,
		loadError,
		loading,
		reload,
		applyFilters,
		openPage,
	};
};
