import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { Accommodation } from '../../types';
import AccommodationCard from './AccommodationCard';
import '../../styles/components/accommodation/_accommodations-list.scss';

const AccommodationList = ({
	accommodations,
	onCardHover,
	cardHeading,
}: {
	accommodations: Accommodation[];
	onCardHover?: (id: number | null) => void;
	cardHeading?: 'h2' | 'h3';
}) => {
	const { t } = useTranslation();
	const handleMouseEnter = useCallback((id: number) => () => onCardHover?.(id), [onCardHover]);

	const handleMouseLeave = useCallback(() => onCardHover?.(null), [onCardHover]);

	if (!accommodations || accommodations.length === 0) {
		return <p className="text-center">{t('accommodations.notFound')}</p>;
	}

	return (
		<div className="accommodations-list-grid">
			{accommodations.map((acc) => (
				// biome-ignore lint/a11y/noStaticElementInteractions: mouse hover for map highlight only
				<div
					key={acc.id}
					className="accommodation-card-wrapper"
					onMouseEnter={handleMouseEnter(acc.id)}
					onMouseLeave={handleMouseLeave}
				>
					<AccommodationCard accommodation={acc} heading={cardHeading} />
				</div>
			))}
		</div>
	);
};

export default React.memo(AccommodationList);
