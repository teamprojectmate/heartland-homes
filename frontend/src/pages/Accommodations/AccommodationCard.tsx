import { BedDouble, Ruler } from 'lucide-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import AccommodationImage from '../../components/AccommodationImage';
import CancellationRule from '../../components/CancellationRule';
import IconBadge from '../../components/IconBadge';
import type { Accommodation } from '../../types';
import { formatMoney } from '../../utils/formatMoney';
import { listingPath, readStay } from '../../utils/stay';
import { localized, mapCity, mapType } from '../../utils/translations/index';

type AccommodationCardProps = {
	accommodation: Accommodation;
	/** One level under the heading over the list */
	heading?: 'h2' | 'h3';
};

const AccommodationCard = ({ accommodation, heading: Heading = 'h3' }: AccommodationCardProps) => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const [address] = useSearchParams();
	const { stay } = accommodation;

	const { label, icon } = mapType(accommodation.type, t);

	return (
		<div className="card-custom">
			<AccommodationImage
				src={accommodation.image}
				alt={accommodation.location || t('accommodations.imageAlt')}
				className="card-img-top-custom"
			/>

			<div className="card-body">
				<Heading className="card-title">
					{localized(accommodation?.name, accommodation?.nameUk, lang) ||
						t('accommodations.noName')}
				</Heading>

				<div className="card-badges">
					<IconBadge icon={icon}>{label}</IconBadge>

					{accommodation.bedrooms != null && accommodation.bedrooms > 0 && (
						<IconBadge icon={BedDouble}>
							{accommodation.bedrooms}{' '}
							{accommodation.bedrooms > 1
								? t('accommodations.bedrooms_other')
								: t('accommodations.bedrooms_one')}
						</IconBadge>
					)}

					{accommodation.size && <IconBadge icon={Ruler}>{accommodation.size}</IconBadge>}
				</div>

				<p className="city-label">
					{`${mapCity(accommodation?.city ?? '', t)}, ${localized(accommodation?.location, accommodation?.locationUk, lang)}`}
				</p>

				<p className="card-price">
					{formatMoney(accommodation.dailyRate)} {t('common.perNight')}
				</p>
				{stay && (
					<p className="card-total">
						<strong>{formatMoney(stay.total)}</strong>{' '}
						{t('accommodations.forNights', { count: stay.nights })}
					</p>
				)}
				<CancellationRule checkIn={readStay(address).checkIn} />

				<Link to={listingPath(accommodation.id, address)} className="btn btn-primary w-100">
					{t('accommodations.moreDetails')}
				</Link>
			</div>
		</div>
	);
};

export default React.memo(AccommodationCard);
