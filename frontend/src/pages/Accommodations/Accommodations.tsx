import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import AccommodationImage from '../../components/AccommodationImage';
import BaseMap from '../../components/BaseMap';
import ErrorState from '../../components/ErrorState';
import Pagination from '../../components/Pagination';
import { CardSkeleton } from '../../components/skeletons';
import { useAccommodationSearch } from '../../hooks/useAccommodationSearch';
import { useScrollPlace } from '../../hooks/useScrollPlace';
import type { Accommodation } from '../../types';
import {
	chosenMore,
	NO_FILTERS,
	type SearchFilters,
	withoutMore,
} from '../../utils/accommodationSearch';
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
			<button type="button" className="map-popup-open" onClick={onOpen}>
				<AccommodationImage src={acc.image} alt={name || t('accommodations.accommodation')} />
			</button>
			<strong>{name}</strong>
			<div>{mapCity(acc.city, t)}</div>
		</div>
	);
};

type SearchResultsProps = {
	search: ReturnType<typeof useAccommodationSearch>;
	summaryRef: RefObject<HTMLParagraphElement | null>;
	onClear: (filters: SearchFilters) => void;
	onPageChange: (page: number) => void;
	onCardHover: (id: number | null) => void;
};

const SearchResults = (props: SearchResultsProps) => {
	const { search, summaryRef, onClear, onPageChange, onCardHover } = props;
	const { t } = useTranslation();
	const { items, filters, page, totalPages, total, loading, loadError, reload } = search;
	const isNothing = !loading && !loadError && items.length === 0;
	const hasMore = chosenMore(filters).length > 0;

	const summary = () => {
		if (loading || loadError) return '';
		if (!isNothing) return t('accommodations.found', { count: total });
		return t(filters.checkIn ? 'accommodations.nothingFree' : 'accommodations.notFound');
	};

	return (
		<>
			{/* Always on the page: only then its new text is read aloud */}
			<p
				ref={summaryRef}
				role="status"
				tabIndex={-1}
				className={`search-summary ${isNothing ? 'search-nothing' : ''}`}
			>
				{summary()}
			</p>
			{loadError && <ErrorState message={loadError} onRetry={reload} />}
			{loading && (
				<div className="page-skeleton__grid">
					{SKELETON_KEYS.map((key) => (
						<CardSkeleton key={key} />
					))}
				</div>
			)}
			{isNothing && Object.values(filters).some(Boolean) && (
				<button
					type="button"
					className="btn btn-secondary search-clear"
					onClick={() => onClear(hasMore ? withoutMore(filters) : NO_FILTERS)}
				>
					{t(hasMore ? 'accommodations.clearFilters' : 'accommodations.clearAll')}
				</button>
			)}
			{!loading && !loadError && !isNothing && (
				<>
					<AccommodationList accommodations={items} onCardHover={onCardHover} cardHeading="h2" />
					<Pagination
						page={page - 1}
						totalPages={totalPages}
						onPageChange={(newPage) => onPageChange(newPage + 1)}
					/>
				</>
			)}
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
	const summaryRef = useRef<HTMLParagraphElement>(null);
	const [highlightedId, setHighlightedId] = useState<number | null>(null);
	const [selectedId, setSelectedId] = useState<number | null>(null);

	const { key } = useLocation();
	const pressedRef = useRef<'page' | 'apply' | null>(null);
	const handlePageChange = (page: number) => {
		pressedRef.current = 'page';
		search.openPage(page);
	};
	const handleApply = (filters: SearchFilters) => {
		pressedRef.current = 'apply';
		search.applyFilters(filters);
	};
	// Not in the click: the old page would still be open, and "Back" would return to the new place
	// biome-ignore lint/correctness/useExhaustiveDependencies: the next step of the history is the reason to move
	useLayoutEffect(() => {
		const pressed = pressedRef.current;
		pressedRef.current = null;
		// The buttons are at the bottom: without this the visitor stays at the end of the new page
		if (pressed === 'page') headingRef.current?.scrollIntoView();
		const summary = summaryRef.current;
		if (pressed !== 'apply' || !summary) return;
		// On a phone the filters fill the screen, and nothing seems to have changed
		const isLow = summary.getBoundingClientRect().top > window.innerHeight / 2;
		if (isLow) summary.scrollIntoView();
	}, [key]);

	// The buttons that clear the filters are gone: without this the keyboard starts from the top
	const handleReset = () => {
		pressedRef.current = null;
		headingRef.current?.focus();
	};
	const handleClear = (filters: SearchFilters) => {
		search.applyFilters(filters);
		summaryRef.current?.focus();
	};

	return (
		<div className="accommodations-page-container accommodations-list-page">
			<div ref={listRef} className="accommodations-list-wrapper">
				<div className="container mt-4">
					<h1 ref={headingRef} tabIndex={-1} className="section-heading mt-5">
						{t('accommodations.title')}
					</h1>
					<AccommodationFilters
						applied={search.filters}
						onApply={handleApply}
						onReset={handleReset}
					/>
					<SearchResults
						search={search}
						summaryRef={summaryRef}
						onClear={handleClear}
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

			{selectedId !== null && (
				<AccommodationModal onClose={() => setSelectedId(null)}>
					<AccommodationDetails id={selectedId} />
				</AccommodationModal>
			)}
		</div>
	);
};

export default Accommodations;
