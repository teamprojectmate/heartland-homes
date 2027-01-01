import { Info, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import AccommodationImage from '../../components/AccommodationImage';
import IconBadge from '../../components/IconBadge';
import { useDemoRules } from '../../hooks/useDemoRules';
import type { Accommodation } from '../../types';
import { formatMoney } from '../../utils/formatMoney';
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
	const { label, icon } = mapType(acc.type as string, t);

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

				<IconBadge icon={icon}>{label}</IconBadge>

				<div className="card-body">
					<p>
						<strong>{t('admin.city')}:</strong> {mapCity(acc.city, t)}
					</p>
					<p className="price">
						<strong>{t('admin.price')}:</strong> {formatMoney(acc.dailyRate)}
					</p>
				</div>

				<div className="admin-card-actions">
					<Link to={`/accommodations/${acc.id}`} className="btn-inline btn-secondary">
						<Info /> {t('common.details')}
					</Link>
					{canChangeListing(acc) && (
						<>
							<Link
								to={`/admin/accommodations/edit/${acc.id}`}
								className="btn-inline btn-secondary"
							>
								<Pencil /> {t('common.edit')}
							</Link>
							<button
								type="button"
								className="btn-inline btn-danger"
								onClick={() => onDelete(acc.id)}
							>
								<Trash2 /> {t('common.delete')}
							</button>
						</>
					)}
				</div>
			</div>
		</div>
	);
};

export default AdminAccommodationCard;
