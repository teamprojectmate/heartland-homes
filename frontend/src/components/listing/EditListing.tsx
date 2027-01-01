import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import {
	getAccommodationById,
	updateAccommodation,
} from '../../api/accommodations/accommodationService';
import { useDemoRules } from '../../hooks/useDemoRules';
import { useHeadingFocus } from '../../hooks/useHeadingFocus';
import { useListPath } from '../../hooks/useListPath';
import { useLoadById } from '../../hooks/useLoadById';
import { getApiErrorMessage } from '../../utils/accommodationPayload';
import PageState from '../PageState';
import { FormSkeleton } from '../skeletons';
import ListingForm from './ListingForm';

type EditListingProps = {
	title: string;
	/** When the page was opened by its address */
	list: string;
};

/** The listing of the address in the form, for its owner and for a manager. */
const EditListing = ({ title, list }: EditListingProps) => {
	const { t } = useTranslation();
	const { id } = useParams();
	const listPath = useListPath(list);
	const { isManager } = useDemoRules();
	const { data: listing, loading, error, load } = useLoadById(getAccommodationById, id);

	const { headingRef, goToHeading } = useHeadingFocus();
	const retry = () => {
		load();
		goToHeading();
	};

	return (
		<>
			<div className="admin-heading">
				<h1 ref={headingRef} tabIndex={-1}>
					{title}
				</h1>
			</div>
			<PageState
				isLoading={loading}
				error={error ? getApiErrorMessage(error, t('accommodations.errorLoading')) : null}
				onRetry={retry}
				isEmpty={!listing}
				skeleton={<FormSkeleton />}
				empty={null}
			>
				{listing && (
					<ListingForm
						key={listing.id}
						listing={listing}
						save={(changed) => updateAccommodation(listing.id, changed)}
						failed={t('accommodations.errorUpdating')}
						listPath={listPath}
						isReviewed={!isManager}
					/>
				)}
			</PageState>
		</>
	);
};

export default EditListing;
