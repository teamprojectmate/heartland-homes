import { Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import AccommodationImage from '../../components/AccommodationImage';
import ErrorState from '../../components/ErrorState';
import IconBadge from '../../components/IconBadge';
import Notification from '../../components/Notification';
import Pagination from '../../components/Pagination';
import { TableSkeleton } from '../../components/skeletons';
import { useCancellableLoad } from '../../hooks/useCancellableLoad';
import { useDemoRules } from '../../hooks/useDemoRules';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useQuestion } from '../../hooks/useQuestion';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
	clearAccommodationsError,
	loadAdminAccommodations,
	removeAccommodation,
	setAdminPage,
	updateAccommodationStatusAsync,
} from '../../store/slices/accommodationsSlice';
import type { Accommodation } from '../../types';
import { formatMoney } from '../../utils/formatMoney';
import { deleteListingQuestion } from '../../utils/questions';
import { localized, mapCity, mapType } from '../../utils/translations';
import AdminTable from '../Admin/AdminTable';
import AdminAccommodationCard from './AdminAccommodationCard';
import AdminListingStatus from './AdminListingStatus';

import '../../styles/components/admin/_admin.scss';
import '../../styles/components/admin/_admin-tables.scss';
import '../../styles/components/admin/_admin-accommodations.scss';

const AdminAccommodations = () => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const navigate = useNavigate();
	const dispatch = useAppDispatch();

	const { user } = useAppSelector((state) => state.auth);
	const {
		items: accommodations,
		loading,
		loadError,
		error,
		adminPage: page,
		totalPages,
	} = useAppSelector((s) => s.accommodations);

	const isManager = user?.cleanRole === 'MANAGER';

	const isMobile = useIsMobile();
	const { canChangeListing } = useDemoRules();
	const { ask, questionWindow } = useQuestion();

	useEffect(() => {
		if (!isManager) navigate('/');
	}, [isManager, navigate]);

	const load = useCallback(
		() => (isManager ? dispatch(loadAdminAccommodations({ page })) : undefined),
		[isManager, dispatch, page],
	);
	const reload = useCancellableLoad(load);

	const handleDelete = async (listing: Accommodation) => {
		if (await ask(deleteListingQuestion(listing, t))) dispatch(removeAccommodation(listing.id));
	};

	const handleStatusChange = useCallback(
		(id: number, status: string) => {
			dispatch(updateAccommodationStatusAsync({ id, status }));
		},
		[dispatch],
	);

	const columns = useMemo(
		() => [
			{ key: 'id', label: 'ID' },
			{
				key: 'name',
				label: t('admin.name'),
				render: (acc: Record<string, unknown>) =>
					localized(acc.name as string, acc.nameUk as string | undefined, lang),
			},
			{
				key: 'city',
				label: t('admin.city'),
				render: (acc: Record<string, unknown>) => mapCity(acc.city as string, t),
			},
			{
				key: 'type',
				label: t('admin.type'),
				render: (acc: Record<string, unknown>) => {
					const { label, icon } = mapType(acc.type as string, t);
					return <IconBadge icon={icon}>{label}</IconBadge>;
				},
			},
			{
				key: 'dailyRate',
				label: t('admin.price'),
				className: 'price',
				render: (acc: Record<string, unknown>) => (
					<span>{formatMoney(acc.dailyRate as number)}</span>
				),
			},
			{
				key: 'image',
				label: t('admin.image'),
				render: (acc: Record<string, unknown>) => (
					<AccommodationImage
						src={acc.image as string | undefined}
						alt={
							localized(acc.name as string, acc.nameUk as string | undefined, lang) ||
							t('accommodations.imageAlt')
						}
						className="table-img"
					/>
				),
			},
			{
				key: 'status',
				label: t('admin.status'),
				render: (acc: Record<string, unknown>) => (
					<AdminListingStatus
						listing={acc as unknown as Accommodation}
						onChange={handleStatusChange}
					/>
				),
			},
		],
		[handleStatusChange, t, lang],
	);

	const renderActions = (acc: Record<string, unknown>) => (
		<div className="action-buttons">
			<Link
				to={`/accommodations/${acc.id}`}
				className="btn-icon btn-secondary"
				title={t('common.details')}
			>
				<Info />
			</Link>
			{canChangeListing(acc) && (
				<>
					<Link
						to={`/admin/accommodations/edit/${acc.id}`}
						className="btn-icon btn-secondary"
						title={t('common.edit')}
					>
						<Pencil />
					</Link>
					<button
						type="button"
						className="btn-icon btn-danger"
						onClick={() => handleDelete(acc as unknown as Accommodation)}
						title={t('common.delete')}
					>
						<Trash2 />
					</button>
				</>
			)}
		</div>
	);

	if (loading) return <TableSkeleton rows={5} columns={6} />;
	if (loadError) return <ErrorState message={loadError} onRetry={reload} />;

	return (
		<div className="container admin-page-container">
			<h1 className="section-heading text-center">{t('accommodations.manageTitle')}</h1>

			{error && (
				<Notification
					message={error}
					type="danger"
					onClose={() => dispatch(clearAccommodationsError())}
				/>
			)}

			<div className="text-end mb-3">
				<Link to="/accommodations/new" className="btn-primary">
					<Plus /> {t('accommodations.addAccommodation')}
				</Link>
			</div>

			{accommodations.length > 0 ? (
				<>
					{isMobile ? (
						<div className="admin-accommodations-cards">
							{accommodations.map((acc) => (
								<AdminAccommodationCard
									key={acc.id}
									acc={acc}
									onStatusChange={handleStatusChange}
									onDelete={handleDelete}
								/>
							))}
						</div>
					) : (
						<AdminTable columns={columns} data={accommodations} actions={renderActions} />
					)}

					<Pagination
						page={page}
						totalPages={totalPages}
						onPageChange={(newPage: number) => dispatch(setAdminPage(newPage))}
					/>
				</>
			) : (
				<p className="text-center">{t('accommodations.noAccommodationsYet')}</p>
			)}
			{questionWindow}
		</div>
	);
};

export default AdminAccommodations;
