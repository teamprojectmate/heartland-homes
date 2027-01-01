import { useTranslation } from 'react-i18next';
import { Link, useResolvedPath } from 'react-router-dom';
import { useListPath } from '../../hooks/useListPath';
import AccommodationDetails from '../Accommodations/AccommodationDetails';

/** The page of a listing under the tabs of a manager. */
const AdminListing = () => {
	const { t } = useTranslation();
	// Without a list behind it, the one whose tab is open
	const { pathname } = useResolvedPath('..', { relative: 'path' });
	const listPath = useListPath(pathname);

	return (
		<>
			<Link to={listPath} className="admin-back">
				← {t('booking.backToList')}
			</Link>
			<AccommodationDetails isUnderTabs />
		</>
	);
};

export default AdminListing;
