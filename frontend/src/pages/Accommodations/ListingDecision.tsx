import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { useDemoRules } from '../../hooks/useDemoRules';
import type { Decision } from '../../hooks/useListingDecision';
import type { Accommodation } from '../../types';
import { formatMoney } from '../../utils/formatMoney';

type ListingDecisionProps = {
	listing: Accommodation;
	/** An answer is on its way, or a new version has just appeared */
	isClosed: boolean;
	onDecide: (next: Decision) => void;
};

/** For a manager, in place of the booking form while guests cannot see the listing. */
const ListingDecision = ({ listing, isClosed, onDecide }: ListingDecisionProps) => {
	const { t } = useTranslation();
	// It may name the list from which the manager came: the form leads back there
	const { state } = useLocation();
	const { isDemoManager, canChangeListing, canSetListingStatus } = useDemoRules();
	const { id, status, dailyRate, maxGuests } = listing;
	const canDecide = canSetListingStatus(listing);

	return (
		<div className="booking-details-card listing-decision">
			<div className="booking-price">
				<div className="price">{formatMoney(dailyRate)}</div>
				<div className="per-night">{t('common.perNight')}</div>
			</div>
			{maxGuests && <p>{t('accommodations.upToGuests', { count: maxGuests })}</p>}
			<p className="listing-decision-note">
				{t(status === 'REJECTED' ? 'accommodations.rejectedNote' : 'accommodations.waitingNote')}
			</p>
			{!canDecide && isDemoManager && (
				<p className="listing-decision-note">{t('accommodations.demoDecisionNote')}</p>
			)}
			{canDecide && (
				<button
					type="button"
					className="btn-primary"
					disabled={isClosed}
					onClick={() => onDecide('PERMITTED')}
				>
					{t('accommodations.approve')}
				</button>
			)}
			{canDecide && status !== 'REJECTED' && (
				<button
					type="button"
					className="btn-danger"
					disabled={isClosed}
					onClick={() => onDecide('REJECTED')}
				>
					{t('accommodations.reject')}
				</button>
			)}
			{canChangeListing(listing) && (
				<Link to={`/admin/accommodations/edit/${id}`} state={state} className="btn-outline">
					{t('common.edit')}
				</Link>
			)}
		</div>
	);
};

export default ListingDecision;
