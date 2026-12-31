import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AccommodationImage from '../../components/AccommodationImage';
import BaseMap from '../../components/BaseMap';
import ErrorState from '../../components/ErrorState';
import Pagination from '../../components/Pagination';
import { CardSkeleton } from '../../components/skeletons';
import { useAccommodationSearch } from '../../hooks/useAccommodationSearch';
import { useScrollPlace } from '../../hooks/useScrollPlace';
import type { Accommodation } from '../../types';
import { NO_FILTERS, type SearchFilters } from '../../utils/accommodationSearch';
import { localized, mapCity } from '../../utils/translations';
import AccommodationDetails from './AccommodationDetails';
import AccommodationFilters from './AccommodationFilters';
import AccommodationList from './AccommodationList';
import AccommodationModal from './AccommodationModal';

import '../../styles/components/accommodation/_accommodations-map.scss';
import '../../styles/components/accommodation/_accommodations-list.scss';

const SKELETON_KEYS = ['1', '2', '3', '4', '5', '6'];

const MapPopup = ({ acc, onOpen }: { acc: Accommodation; onOpen: () => void }) => {
	const { t, i18n } = useTranslation();
	const name = localized(acc.name, acc.nameUk, i18n.language);

	return (
		<div style={{ width: '150px' }}>
			<AccommodationImage
				src={acc.image}
				alt={name || t('accommodations.accommodation')}
				style={{ width: '100%', borderRadius: '6px', marginBottom: '6px', cursor: 'pointer' }}
				onClick={onOpen}
				onKeyDown={(e) => {
					if (e.key === 'Enter') onOpen();
				}}
			/>
			<strong>{name}</strong>
			<div>{mapCity(acc.city, t)}</div>
		</div>
	);
};

type SearchResultsProps = {
	search: ReturnType<typeof useAccommodationSearch>;
	onApply: (filters: SearchFilters) => void;
	onPageChange: (page: number) => void;
	onCardHover: (id: number | null) => void;
};

const SearchResults = ({ search, onApply, onPageChange, onCardHover }: SearchResultsProps) => {
	const { t } = useTranslation();
	const { items, filters, page, totalPages, loading, loadError, reload } = search;

	if (loadError) return <ErrorState message={loadError} onRetry={reload} />;
	if (loading) {
		return (
			<div className="page-skeleton__grid">
				{SKELETON_KEYS.map((key) => (
					<CardSkeleton key={key} />
				))}
			</div>
		);
	}
	if (items.length === 0) {
		return (
			<div className="search-nothing" role="status">
				<p>{t(filters.checkIn ? 'accommodations.nothingFree' : 'accommodations.notFound')}</p>
				{Object.values(filters).some(Boolean) && (
					<button type="button" className="btn btn-secondary" onClick={() => onApply(NO_FILTERS)}>
						{t('accommodations.clearFilters')}
					</button>
				)}
			</div>
		);
	}

	return (
		<>
			<AccommodationList accommodations={items} onCardHover={onCardHover} />
			<Pagination
				page={page - 1}
				totalPages={totalPages}
				onPageChange={(newPage) => onPageChange(newPage + 1)}
			/>
		</>
	);
};

const Accommodations = () => {
	const { t } = useTranslation();
	const search = useAccommodationSearch();
	const headingRef = useRef<HTMLHeadingElement>(null);
	// On a wide screen the list scrolls by itself, next to the map
	const listRef = useRef<HTMLDivElement>(null);
	const getList = useCallback(() => listRef.current, []);
	useScrollPlace('listings', getList);
	const [highlightedId, setHighlightedId] = useState<number | null>(null);
	const [selectedId, setSelectedId] = useState<number | null>(null);

	const pressedPageRef = useRef<number | null>(null);
	const handlePageChange = (page: number) => {
		pressedPageRef.current = page;
		search.openPage(page);
	};
	// The buttons are at the bottom: without this the visitor stays at the end of the new page.
	// Not in the click: the old page would still be open, and "Back" would return to its heading
	useLayoutEffect(() => {
		if (pressedPageRef.current !== search.page) return;
		pressedPageRef.current = null;
		headingRef.current?.scrollIntoView();
	}, [search.page]);

	const handleApply = (filters: SearchFilters) => {
		search.applyFilters(filters);
		// The button that cleared the filters is gone: without this the keyboard starts from the top
		if (!Object.values(filters).some(Boolean)) headingRef.current?.focus();
	};

	return (
		<div className="accommodations-page-container accommodations-list-page">
			<div ref={listRef} className="accommodations-list-wrapper">
				<div className="container mt-4">
					<h2 ref={headingRef} tabIndex={-1} className="section-heading mt-5">
						{t('accommodations.title')}
					</h2>
					<AccommodationFilters applied={search.filters} onApply={handleApply} />
					<SearchResults
						search={search}
						onApply={handleApply}
						onPageChange={handlePageChange}
						onCardHover={setHighlightedId}
					/>
				</div>
			</div>

			<div className="accommodations-map-wrapper">
				<BaseMap
					items={search.mapItems}
					highlightedId={highlightedId}
					renderPopup={(acc) => <MapPopup acc={acc} onOpen={() => setSelectedId(acc.id)} />}
				/>
			</div>

			<AccommodationModal isOpen={selectedId !== null} onClose={() => setSelectedId(null)}>
				{selectedId !== null && <AccommodationDetails id={selectedId} />}
			</AccommodationModal>
		</div>
	);
};

export default Accommodations;
