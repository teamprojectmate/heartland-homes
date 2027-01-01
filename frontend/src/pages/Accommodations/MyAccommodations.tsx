import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import ErrorState from '../../components/ErrorState';
import StatusBadge from '../../components/status/StatusBadge';
import { useCancellableLoad } from '../../hooks/useCancellableLoad';
import { useDemoRules } from '../../hooks/useDemoRules';
import { useQuestion } from '../../hooks/useQuestion';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { loadMyAccommodations, removeAccommodation } from '../../store/slices/accommodationsSlice';
import type { Accommodation } from '../../types';
import { formatMoney } from '../../utils/formatMoney';
import { deleteListingQuestion } from '../../utils/questions';
import { localized, mapCity } from '../../utils/translations';
import '../../styles/components/admin/_admin-tables.scss';

const MyAccommodations = () => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const dispatch = useAppDispatch();
	const { canChangeListing } = useDemoRules();
	const { ask, questionWindow } = useQuestion();
	const { items, loading, loadError, requestId } = useAppSelector((s) => s.accommodations);
	// Until its own request starts, the shared list still holds the listings of the previous page
	const [previousRequestId] = useState(requestId);

	const load = useCallback(() => dispatch(loadMyAccommodations()), [dispatch]);
	const reload = useCancellableLoad(load);

	const handleDelete = async (listing: Accommodation) => {
		if (await ask(deleteListingQuestion(listing, t))) dispatch(removeAccommodation(listing.id));
	};

	if (loading || requestId === previousRequestId)
		return <p className="text-center mt-5">{t('common.loading')}</p>;
	if (loadError) return <ErrorState message={loadError} onRetry={reload} />;

	return (
		<div className="container page">
			<h1 className="section-heading">{t('accommodations.myTitle')}</h1>

			<div className="text-end mb-3">
				<Link to="/accommodations/new" className="btn-primary">
					<Plus /> {t('accommodations.addNew')}
				</Link>
			</div>

			{items.length > 0 ? (
				<table className="admin-table">
					<thead>
						<tr>
							<th>{t('admin.name')}</th>
							<th>{t('admin.city')}</th>
							<th>{t('admin.price')}</th>
							<th>{t('admin.status')}</th>
							<th>{t('admin.actions')}</th>
						</tr>
					</thead>
					<tbody>
						{items.map((acc) => (
							<tr key={acc.id}>
								<td>{localized(acc.name, acc.nameUk, lang)}</td>
								<td>{mapCity(acc.city, t)}</td>
								<td>{formatMoney(acc.dailyRate)}</td>
								<td>
									<StatusBadge status={acc.status ?? ''} context="accommodation" />
								</td>
								<td>
									{canChangeListing(acc) && (
										<>
											<Link
												to={`/my-accommodations/edit/${acc.id}`}
												className="btn-icon btn-secondary"
												title={t('common.edit')}
											>
												<Pencil />
											</Link>
											<button
												type="button"
												className="btn-icon btn-danger"
												onClick={() => handleDelete(acc)}
												title={t('common.delete')}
											>
												<Trash2 />
											</button>
										</>
									)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			) : (
				<p className="text-center">{t('accommodations.noAccommodations')}</p>
			)}
			{questionWindow}
		</div>
	);
};

export default MyAccommodations;
