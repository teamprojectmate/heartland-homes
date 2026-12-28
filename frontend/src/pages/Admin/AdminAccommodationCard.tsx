import { useTranslation } from 'react-i18next';
import { FaEdit, FaTrash } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import AccommodationImage from '../../components/AccommodationImage';
import { useDemoRules } from '../../hooks/useDemoRules';
import type { Accommodation } from '../../types';
import { localized, mapCity, mapType } from '../../utils/translations';
import AdminListingStatus from './AdminListingStatus';

type AdminAccommodationCardProps = {
	acc: Accommodation;
	onStatusChange: (id: number, status: string) => void;
	onDelete: (id: number) => void;
};

const AdminAccommodationCard = ({ acc, onStatusChange, onDelete }: AdminAccommodationCardProps) => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const { canChangeListing } = useDemoRules();
	const { label, icon, color } = mapType(acc.type as string, t);

	return (
		<div className="admin-accommodation-card">
			<AccommodationImage
				src={acc.image}
				alt={localized(acc.name, acc.nameUk, lang) || t('accommodations.accommodation')}
				className="accommodation-card-img"
			/>

			<div className="accommodation-card-content">
				<div className="card-header">
					<h3 className="accommodation-title">{localized(acc.name, acc.nameUk, lang)}</h3>
					<AdminListingStatus listing={acc} onChange={onStatusChange} />
				</div>

				<div className="badge badge-type" style={{ backgroundColor: color }}>
					{icon} {label}
				</div>

				<div className="card-body">
					<p>
						<strong>{t('admin.city')}:</strong> {mapCity(acc.city, t)}
					</p>
					<p className="price">
						<strong>{t('admin.price')}:</strong> {acc.dailyRate} {t('common.currency')}
					</p>
				</div>

				{canChangeListing(acc) && (
					<div className="admin-card-actions">
						<Link to={`/admin/accommodations/edit/${acc.id}`} className="btn-inline btn-secondary">
							<FaEdit /> {t('common.edit')}
						</Link>
						<button
							type="button"
							className="btn-inline btn-danger"
							onClick={() => onDelete(acc.id)}
						>
							<FaTrash /> {t('common.delete')}
						</button>
					</div>
				)}
			</div>
		</div>
	);
};

export default AdminAccommodationCard;
