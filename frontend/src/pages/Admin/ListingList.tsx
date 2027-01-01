import { Building2, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { deleteAccommodation } from '../../api/accommodations/accommodationService';
import AccommodationImage from '../../components/AccommodationImage';
import StatusBadge from '../../components/status/StatusBadge';
import { useDemoRules } from '../../hooks/useDemoRules';
import type { ListPage } from '../../hooks/useListPage';
import { useListState } from '../../hooks/useListPath';
import { useQuestion } from '../../hooks/useQuestion';
import type { Accommodation, AccommodationStatus } from '../../types';
import { formatMoney } from '../../utils/formatMoney';
import { deleteListingQuestion } from '../../utils/questions';
import { localized, mapCity } from '../../utils/translations';
import AdminList from './AdminList';
import type { Column } from './AdminTable';

type ListingListProps<Status extends AccommodationStatus> = {
	list: ListPage<Accommodation, Status>;
	title: string;
	empty: string;
	/** Without the id */
	editPath: string;
	/** The name of a listing opens its page here; without it the name is not a link */
	openPath?: string;
	statuses?: readonly Status[];
	onDeleted?: () => void;
};

/** The listings of an owner or of everybody, with «Edit» and «Delete». */
const ListingList = <Status extends AccommodationStatus>({
	list,
	title,
	empty,
	editPath,
	openPath,
	statuses,
	onDeleted,
}: ListingListProps<Status>) => {
	const { t, i18n } = useTranslation();
	const { canChangeListing } = useDemoRules();
	const { ask, questionWindow } = useQuestion();
	const listState = useListState();

	const nameOf = ({ name, nameUk }: Accommodation) =>
		localized(name, nameUk, i18n.language) || t('accommodations.noName');

	const handleDelete = async (listing: Accommodation) => {
		if (!(await ask(deleteListingQuestion(listing, t)))) return;
		await list.remove(listing.id, () => deleteAccommodation(listing.id));
		onDeleted?.();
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
			render: (listing) =>
				openPath ? (
					<Link to={`${openPath}/${listing.id}`} state={listState}>
						{nameOf(listing)}
					</Link>
				) : (
					<strong>{nameOf(listing)}</strong>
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

	const actionsOf = (listing: Accommodation) =>
		canChangeListing(listing) && (
			<>
				<Link to={`${editPath}/${listing.id}`} state={listState} className="btn-outline">
					{t('common.edit')}
				</Link>
				<button type="button" className="btn-danger" onClick={() => handleDelete(listing)}>
					{t('common.delete')}
				</button>
			</>
		);

	return (
		<>
			<AdminList
				list={list}
				title={title}
				columns={columns}
				filter={statuses && { statuses, context: 'accommodation' }}
				empty={{ icon: Building2, title: empty }}
				actions={actionsOf}
			>
				<Link to="/accommodations/new" className="btn-primary">
					<Plus /> {t('accommodations.addAccommodation')}
				</Link>
			</AdminList>
			{questionWindow}
		</>
	);
};

export default ListingList;
