import { ClipboardCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { fetchAccommodations } from '../../api/accommodations/accommodationService';
import AccommodationImage from '../../components/AccommodationImage';
import { PAGE_SIZE, useListPage } from '../../hooks/useListPage';
import { useListState } from '../../hooks/useListPath';
import type { Accommodation } from '../../types';
import { formatDate } from '../../utils/dateCalc';
import { localized, mapCity } from '../../utils/translations';
import AdminList from './AdminList';
import type { Column } from './AdminTable';

const FAILED = { load: 'Failed to load accommodations' };

const fetchPage = ({ page }: { page: number }, signal: AbortSignal) =>
	fetchAccommodations(
		{ page, size: PAGE_SIZE, status: 'REQUIRES_VERIFICATION', sort: 'createdAt,asc' },
		signal,
	);

/** Listings that wait for a manager, the oldest first. */
const AdminReview = () => {
	const { t, i18n } = useTranslation();
	const list = useListPage<Accommodation>({ fetchPage, failed: FAILED });
	const listState = useListState();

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
			render: ({ name, nameUk }) => (
				<strong>{localized(name, nameUk, i18n.language) || t('accommodations.noName')}</strong>
			),
		},
		{ key: 'city', label: t('admin.city'), render: ({ city }) => mapCity(city, t) },
		{
			key: 'owner',
			label: t('admin.owner'),
			kind: 'long',
			render: ({ user }) => [user?.firstName, user?.lastName].filter(Boolean).join(' ') || '—',
		},
		{ key: 'createdAt', label: t('admin.added'), render: ({ createdAt }) => formatDate(createdAt) },
	];

	return (
		<AdminList
			list={list}
			title={t('admin.waiting')}
			columns={columns}
			empty={{ icon: ClipboardCheck, title: t('admin.nothingWaits') }}
			actions={({ id }) => (
				<Link to={`/admin/review/${id}`} state={listState} className="btn-primary">
					{t('admin.look')}
				</Link>
			)}
		/>
	);
};

export default AdminReview;
