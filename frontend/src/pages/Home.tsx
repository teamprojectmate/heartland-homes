import React, { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import AccommodationsSection from '../components/Home/AccommodationsSection';
import HeroSection from '../components/Home/HeroSection';
import OffersSection from '../components/Home/OffersSection';
import { useCancellableLoad } from '../hooks/useCancellableLoad';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { loadAccommodations } from '../store/slices/accommodationsSlice';
import { NO_FILTERS, type SearchFilters, searchPath } from '../utils/accommodationSearch';

const TOP_COUNT = 3;
const TOP_QUERY = { filters: NO_FILTERS, page: 0, size: TOP_COUNT };

const Home = () => {
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const { query, items, loading, loadError } = useAppSelector((state) => state.accommodations);
	// Before the first request the store holds the list of another page
	const isOurs = query === TOP_QUERY;

	const loadTopAccommodations = useCallback(
		() => dispatch(loadAccommodations(TOP_QUERY)),
		[dispatch],
	);
	const reload = useCancellableLoad(loadTopAccommodations);

	const handleSearch = useCallback(
		(filters: SearchFilters) => navigate(searchPath(filters)),
		[navigate],
	);

	const topAccommodations = useMemo(() => items.slice(0, TOP_COUNT), [items]);

	return (
		<div className="home-page">
			<HeroSection onSearch={handleSearch} />
			<AccommodationsSection
				loading={!isOurs || loading}
				error={isOurs ? loadError : null}
				accommodations={topAccommodations}
				onRetry={reload}
			/>
			<OffersSection />
		</div>
	);
};

export default React.memo(Home);
