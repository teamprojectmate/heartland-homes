import { BedDouble, Ruler } from 'lucide-react';
import { type ReactNode, type RefObject, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { getAccommodationById } from '../../api/accommodations/accommodationService';
import AccommodationImage from '../../components/AccommodationImage';
import BaseMap from '../../components/BaseMap';
import { BookingBox } from '../../components/booking';
import ErrorState from '../../components/ErrorState';
import IconBadge from '../../components/IconBadge';
import { FormSkeleton } from '../../components/skeletons';
import StatusBadge from '../../components/status/StatusBadge';
import { useDemoRules } from '../../hooks/useDemoRules';
import { useListingDecision } from '../../hooks/useListingDecision';
import { useLoadById } from '../../hooks/useLoadById';
import type { Accommodation } from '../../types';
import { getApiErrorMessage } from '../../utils/accommodationPayload';
import { localized, mapAmenity, mapCity, mapType } from '../../utils/translations';
import AccommodationGallery from './AccommodationGallery';
import ListingDecision from './ListingDecision';
import OtherLanguage from './OtherLanguage';

import '../../styles/components/accommodation/_accommodation-details.scss';
import '../../styles/components/accommodation/_accommodation-gallery.scss';

type ListingProps = {
	accommodation: Accommodation;
	headingRef: RefObject<HTMLHeadingElement | null>;
	/** A manager looks at it: with the status */
	isManager: boolean;
	/** Nobody can book it yet, and both languages are read */
	isForReview: boolean;
	/** The right column: to book, or to decide */
	children: ReactNode;
};

const Listing = ({ accommodation, headingRef, isManager, isForReview, children }: ListingProps) => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;

	const name =
		localized(accommodation.name, accommodation.nameUk, lang) || t('accommodations.noName');
	const description =
		localized(accommodation.description, accommodation.descriptionUk, lang) ||
		accommodation.descriptionUk;
	const { label: typeLabel, icon: typeIcon } = mapType(accommodation.type, t);

	return (
		<div className="accommodation-details-page">
			<div className="page-header">
				<h2 className="page-title">{t('accommodations.detailsTitle')}</h2>
				<h3 className="page-subtitle" ref={headingRef} tabIndex={-1}>
					<strong>{name}</strong>
				</h3>
				{isManager && (
					<p role="status" className="listing-status">
						<StatusBadge status={accommodation.status} context="accommodation" />
					</p>
				)}
				<p className="page-subtitle">
					{mapCity(accommodation?.city ?? '', t)},{' '}
					{localized(accommodation?.location, accommodation?.locationUk, lang)}
				</p>
			</div>

			<div className="details-grid">
				<div className="left-column">
					<div className="gallery-wrapper">
						<AccommodationGallery
							cover={accommodation.image}
							images={accommodation.images}
							name={name}
						/>
					</div>

					<div className="details-card">
						{description && (
							<>
								<h4 className="details-section-title">{t('accommodations.description')}</h4>
								<p className="listing-description">{description}</p>
							</>
						)}
						{isForReview && <OtherLanguage listing={accommodation} />}
						<h4 className="details-section-title">{t('accommodations.information')}</h4>

						<div className="characteristics-inline">
							<IconBadge icon={typeIcon}>{typeLabel}</IconBadge>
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

						<div className="mt-3">
							<strong>{t('accommodations.amenities')}:</strong>
							<div className="badge-group mt-2">
								{accommodation?.amenities?.length > 0 ? (
									accommodation.amenities.map((amenity: string) => {
										const { label, icon } = mapAmenity(amenity, t);
										return (
											<IconBadge key={amenity} icon={icon}>
												{label}
											</IconBadge>
										);
									})
								) : (
									<span className="text-muted">{t('accommodations.noAmenities')}</span>
								)}
							</div>
						</div>
					</div>
				</div>

				<div className="right-column">{children}</div>
			</div>

			{accommodation?.latitude && accommodation?.longitude && (
				<div className="location-map-full">
					<h4 className="details-section-title">{t('accommodations.location')}</h4>
					<BaseMap
						items={[accommodation]}
						renderPopup={(acc) => (
							<div style={{ width: '150px' }}>
								<AccommodationImage
									src={acc.image}
									alt={acc.name}
									style={{ width: '100%', borderRadius: '6px', marginBottom: '6px' }}
								/>
								<strong>{localized(acc.name, acc.nameUk as string | undefined, lang)}</strong>
								<div>{mapCity(acc.city, t)}</div>
							</div>
						)}
					/>
				</div>
			)}
		</div>
	);
};

type AccommodationDetailsProps = {
	id?: number | string;
	/** Under the tabs of a manager the link back is already there */
	isUnderTabs?: boolean;
};

const AccommodationDetails = ({ id: propId, isUnderTabs }: AccommodationDetailsProps) => {
	const { t } = useTranslation();
	const { id: routeId } = useParams();
	const id = propId || routeId;
	const { isManager, canSetListingStatus } = useDemoRules();
	const headingRef = useRef<HTMLHeadingElement>(null);

	const {
		data: accommodation,
		setData,
		loading,
		error,
		load,
	} = useLoadById(getAccommodationById, id);
	const { decide, isClosed, notice, questionWindow } = useListingDecision({
		id,
		shown: loading ? null : accommodation,
		headingRef,
		onSaved: (saved) => setData((now) => now && { ...now, ...saved }),
		reload: load,
	});

	const renderListing = () => {
		if (loading) return <FormSkeleton />;
		if (error || !accommodation)
			return (
				<div className="container" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
					<ErrorState
						message={getApiErrorMessage(error, t('accommodations.errorLoadingDetails'))}
						onRetry={load}
					/>
					{!isUnderTabs && (
						<Link to="/accommodations" className="btn-primary" style={{ marginTop: '1rem' }}>
							{t('common.back')}
						</Link>
					)}
				</div>
			);

		const isForReview = isManager && accommodation.status !== 'PERMITTED';
		return (
			<Listing
				accommodation={accommodation}
				headingRef={headingRef}
				isManager={isManager}
				isForReview={isForReview}
			>
				{isForReview ? (
					<ListingDecision
						listing={accommodation}
						isClosed={isClosed}
						onDecide={(next) => decide(accommodation, next)}
					/>
				) : (
					<BookingBox accommodation={accommodation} isWindow={Boolean(propId)} />
				)}
				{!isForReview && canSetListingStatus(accommodation) && (
					<button
						type="button"
						className="listing-reject"
						disabled={isClosed}
						onClick={() => decide(accommodation, 'REJECTED')}
					>
						{t('accommodations.rejectApproved')}
					</button>
				)}
			</Listing>
		);
	};

	return (
		<>
			{notice}
			{renderListing()}
			{questionWindow}
		</>
	);
};

export default AccommodationDetails;
