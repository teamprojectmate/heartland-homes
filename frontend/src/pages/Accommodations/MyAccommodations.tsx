import { useTranslation } from 'react-i18next';
import { fetchMyAccommodations } from '../../api/accommodations/accommodationService';
import { PAGE_SIZE, useListPage } from '../../hooks/useListPage';
import type { Accommodation } from '../../types';
import ListingList from '../Admin/ListingList';

const FAILED = {
	load: 'Failed to load your accommodations',
	remove: 'Failed to delete accommodation',
};

const fetchPage = ({ page }: { page: number }, signal: AbortSignal) =>
	fetchMyAccommodations({ page, size: PAGE_SIZE }, signal);

const MyAccommodations = () => {
	const { t } = useTranslation();
	const list = useListPage<Accommodation>({ fetchPage, failed: FAILED });

	return (
		<div className="account-page">
			<ListingList
				list={list}
				title={t('accommodations.myTitle')}
				empty={t('accommodations.noAccommodations')}
				editPath="/my-accommodations/edit"
			/>
		</div>
	);
};

export default MyAccommodations;
