import { useTranslation } from 'react-i18next';
import { fetchAccommodations } from '../../api/accommodations/accommodationService';
import { PAGE_SIZE, useListPage } from '../../hooks/useListPage';
import { useRecountWaiting } from '../../hooks/useWaitingCount';
import type { Accommodation, AccommodationStatus } from '../../types';
import ListingList from './ListingList';

const STATUSES: AccommodationStatus[] = ['REQUIRES_VERIFICATION', 'PERMITTED', 'REJECTED'];
const FAILED = {
	load: 'Failed to load accommodations',
	remove: 'Failed to delete accommodation',
};

// A search without a status: for a manager it finds the listings that are not approved too
const fetchPage = (query: { page: number; status?: AccommodationStatus }, signal: AbortSignal) =>
	fetchAccommodations({ ...query, size: PAGE_SIZE }, signal);

const AdminAccommodations = () => {
	const { t } = useTranslation();
	const list = useListPage<Accommodation, AccommodationStatus>({
		fetchPage,
		failed: FAILED,
		statuses: STATUSES,
	});

	return (
		<ListingList
			list={list}
			title={t('admin.accommodations')}
			empty={t('accommodations.noAccommodationsYet')}
			editPath="/admin/accommodations/edit"
			openPath="/admin/accommodations"
			statuses={STATUSES}
			onDeleted={useRecountWaiting()}
		/>
	);
};

export default AdminAccommodations;
