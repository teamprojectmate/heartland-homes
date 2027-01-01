import { Building2, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
	deleteAccommodation,
	fetchAccommodations,
} from '../../api/accommodations/accommodationService';
import AccommodationImage from '../../components/AccommodationImage';
import StatusBadge from '../../components/status/StatusBadge';
import { useDemoRules } from '../../hooks/useDemoRules';
import { PAGE_SIZE, useListPage } from '../../hooks/useListPage';
import { useListState } from '../../hooks/useListPath';
import { useQuestion } from '../../hooks/useQuestion';
import { useRecountWaiting } from '../../hooks/useWaitingCount';
import type { Accommodation, AccommodationStatus } from '../../types';
import { formatMoney } from '../../utils/formatMoney';
import { deleteListingQuestion } from '../../utils/questions';
import { localized, mapCity } from '../../utils/translations';
import AdminList from './AdminList';
import type { Column } from './AdminTable';

const STATUSES: AccommodationStatus[] = ['REQUIRES_VERIFICATION', 'PERMITTED', 'REJECTED'];
const FAILED = {
	load: 'Failed to load accommodations',
	remove: 'Failed to delete accommodation',
};

// A search without a status: for a manager it finds the listings that are not approved too
const fetchPage = (query: { page: number; status?: AccommodationStatus }, signal: AbortSignal) =>
	fetchAccommodations({ ...query, size: PAGE_SIZE }, signal);

const AdminAccommodations = () => {
	const { t, i18n } = useTranslation();
	const { canChangeListing } = useDemoRules();
	const { ask, questionWindow } = useQuestion();
	const list = useListPage<Accommodation, AccommodationStatus>({
		fetchPage,
		failed: FAILED,
		statuses: STATUSES,
	});
	const listState = useListState();
	const recount = useRecountWaiting();

	const nameOf = ({ name, nameUk }: Accommodation) =>
		localized(name, nameUk, i18n.language) || t('accommodations.noName');

	const handleDelete = async (listing: Accommodation) => {
		if (!(await ask(deleteListingQuestion(listing, t)))) return;
		await list.remove(listing.id, () => deleteAccommodation(listing.id));
		recount();
	};

	const columns: Column<Accommodation>[] = [
		{
			key: 'image',
			label: t('admin.image'),
			kind: 'photo',
			render: ({ image }) => <AccommodationImage src={image} alt="" />,
		},
		{
			key: 'name',
			label: t('admin.name'),
			kind: 'title',
			render: (listing) => (
				<Link to={`/admin/accommodations/${listing.id}`} state={listState}>
					{nameOf(listing)}
				</Link>
			),
		},
		{ key: 'city', label: t('admin.city'), render: ({ city }) => mapCity(city, t) },
		{
			key: 'dailyRate',
			label: t('admin.dailyRate'),
			kind: 'number',
			render: ({ dailyRate }) => formatMoney(dailyRate),
		},
		{
			key: 'status',
			label: t('admin.status'),
			render: ({ status }) => <StatusBadge status={status} context="accommodation" />,
		},
	];

	return (
		<>
			<AdminList
				list={list}
				title={t('admin.accommodations')}
				columns={columns}
				filter={{ statuses: STATUSES, context: 'accommodation' }}
				empty={{ icon: Building2, title: t('accommodations.noAccommodationsYet') }}
				actions={(listing) =>
					canChangeListing(listing) && (
						<>
							<Link
								to={`/admin/accommodations/edit/${listing.id}`}
								state={listState}
								className="btn-outline"
							>
								{t('common.edit')}
							</Link>
							<button type="button" className="btn-danger" onClick={() => handleDelete(listing)}>
								{t('common.delete')}
							</button>
						</>
					)
				}
			>
				<Link to="/accommodations/new" className="btn-primary">
					<Plus /> {t('accommodations.addAccommodation')}
				</Link>
			</AdminList>
			{questionWindow}
		</>
	);
};

export default AdminAccommodations;
