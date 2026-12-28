import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import AccommodationImage from '../../components/AccommodationImage';
import StatusSelect from '../../components/selects/StatusSelect';
import { useDemoRules } from '../../hooks/useDemoRules';
import { formatDate } from '../../utils/dateCalc';
import { formatMoney } from '../../utils/formatMoney';
import { localized, mapStatus } from '../../utils/translations';

import '../../styles/components/admin/_admin-bookings.scss';

type AdminBookingCardProps = {
	booking: Record<string, unknown> & {
		accommodation?: { image?: string; name?: string };
		user?: { firstName: string; lastName: string; email: string };
		userId?: number;
		checkInDate: string;
		checkOutDate: string;
		totalPrice?: number;
		status: string;
		isPractice?: boolean;
		payment?: { status: string };
		id: number;
	};
	onDelete: (id: number) => void;
	onStatusChange: (booking: Record<string, unknown>, newStatus: string) => void;
};

const AdminBookingActions = ({ booking, onDelete, onStatusChange }: AdminBookingCardProps) => {
	const { t } = useTranslation();
	const { isDemoManager, canSetBookingStatus } = useDemoRules();

	return (
		<div className="card-actions">
			{canSetBookingStatus(booking) && (
				<StatusSelect
					type="booking"
					value={booking.status}
					onChange={(newStatus) => onStatusChange(booking, newStatus)}
				/>
			)}
			{!isDemoManager && (
				<button
					type="button"
					className="btn-inline btn-danger"
					onClick={() => onDelete(booking.id)}
				>
					<Trash2 />
					{t('common.delete')}
				</button>
			)}
		</div>
	);
};

const AdminBookingCard = ({ booking, onDelete, onStatusChange }: AdminBookingCardProps) => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const status = mapStatus(booking.status, t);

	return (
		<div className="admin-booking-card">
			<AccommodationImage
				src={booking.accommodation?.image}
				alt={
					localized(
						booking.accommodation?.name,
						(booking.accommodation as Record<string, unknown>)?.nameUk as string | undefined,
						lang,
					) || t('accommodations.accommodation')
				}
				className="booking-card-img"
			/>

			<div className="booking-card-content">
				<div className="card-header">
					<h3 className="admin-booking-title">
						{localized(
							booking.accommodation?.name,
							(booking.accommodation as Record<string, unknown>)?.nameUk as string | undefined,
							lang,
						) || t('accommodations.noName')}
					</h3>
				</div>

				<div className="card-body">
					<p>
						<strong>{t('booking.user')}:</strong>{' '}
						{booking.user
							? `${booking.user.firstName} ${booking.user.lastName} (${booking.user.email})`
							: booking.userId || '—'}
					</p>

					<p>
						<strong>{t('booking.dates')}:</strong> {formatDate(booking.checkInDate)} →{' '}
						{formatDate(booking.checkOutDate)}
					</p>

					<p className="price">
						<strong>{t('booking.totalPrice')}:</strong> {formatMoney(booking.totalPrice)}
					</p>

					<p>
						<strong>{t('booking.status')}:</strong>{' '}
						<span className={`badge badge-status badge-status-${status.slug}`}>{status.label}</span>
					</p>

					<p>
						<strong>{t('booking.payment')}:</strong>{' '}
						{booking.payment ? (
							<span
								className={`badge badge-status badge-status-${
									booking.payment.status === 'PAID' ? 'paid' : 'pending'
								}`}
							>
								{booking.payment.status === 'PAID' ? t('status.paid') : t('status.awaitingPayment')}
							</span>
						) : (
							<span className="badge badge-status badge-status-unknown">—</span>
						)}
					</p>
				</div>

				<AdminBookingActions
					booking={booking}
					onDelete={onDelete}
					onStatusChange={onStatusChange}
				/>
			</div>
		</div>
	);
};

export default AdminBookingCard;
