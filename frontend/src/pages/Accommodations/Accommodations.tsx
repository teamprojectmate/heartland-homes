import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import BaseMap from '../../components/BaseMap';
import ErrorState from '../../components/ErrorState';
import Pagination from '../../components/Pagination';
import { CardSkeleton } from '../../components/skeletons';
import { useAccommodationSearch } from '../../hooks/useAccommodationSearch';
import type { Accommodation } from '../../types';
import { getSafeImageUrl } from '../../utils/getSafeImageUrl';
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
			<img
				src={acc.image ? getSafeImageUrl(acc.image) : '/no-image.png'}
				alt={name || t('accommodations.accommodation')}
				style={{ width: '100%', borderRadius: '6px', marginBottom: '6px', cursor: 'pointer' }}
				onError={(e) => (e.currentTarget.src = '/no-image.png')}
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
	onPageChange: (page: number) => void;
	onCardHover: (id: number | null) => void;
};

const SearchResults = ({ search, onPageChange, onCardHover }: SearchResultsProps) => {
	const { t } = useTranslation();
	const { items, page, totalPages, loading, loadError, reload } = search;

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
	if (items.length === 0) return <p className="text-center">{t('accommodations.notFound')}</p>;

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
	const [highlightedId, setHighlightedId] = useState<number | null>(null);
	const [selectedId, setSelectedId] = useState<number | null>(null);

	const handlePageChange = (page: number) => {
		search.openPage(page);
		// The buttons are at the bottom: without this the visitor stays at the end of the new page
		headingRef.current?.scrollIntoView();
	};

	return (
		<div className="accommodations-page-container accommodations-list-page">
			<div className="accommodations-list-wrapper">
				<div className="container mt-4">
					<h2 ref={headingRef} className="section-heading mt-5">
						{t('accommodations.title')}
					</h2>
					<AccommodationFilters applied={search.filters} onApply={search.applyFilters} />
					<SearchResults
						search={search}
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
