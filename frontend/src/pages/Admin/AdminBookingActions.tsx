import { useTranslation } from 'react-i18next';
import { useDemoRules } from '../../hooks/useDemoRules';
import type { Booking, BookingStatus } from '../../types';
import { NEXT_STATUSES } from '../../utils/bookingRules';

/** A button for each status that can follow. Nothing leads back to waiting. */
const BUTTONS: Partial<Record<BookingStatus, { name: string; look: string }>> = {
	CONFIRMED: { name: 'admin.confirmBooking', look: 'btn-primary' },
	COMPLETED: { name: 'admin.completeBooking', look: 'btn-primary' },
	CANCELED: { name: 'booking.cancelYes', look: 'btn-danger' },
};

type AdminBookingActionsProps = {
	booking: Booking;
	/** The answer to the last press is on its way */
	isSaving: boolean;
	onStatusChange: (next: BookingStatus) => void;
	onDelete: () => void;
};

const AdminBookingActions = ({
	booking,
	isSaving,
	onStatusChange,
	onDelete,
}: AdminBookingActionsProps) => {
	const { t } = useTranslation();
	const { isDemoManager, canSetBookingStatus } = useDemoRules();
	const next = canSetBookingStatus(booking) ? (NEXT_STATUSES[booking.status] ?? []) : [];
	const canDelete = !isDemoManager && !booking.payment;
	if (!next.length && !canDelete) return null;

	return (
		<div className="admin-booking-actions">
			{next.map((status) => {
				const button = BUTTONS[status];
				return (
					button && (
						<button
							key={status}
							type="button"
							className={button.look}
							disabled={isSaving}
							onClick={() => onStatusChange(status)}
						>
							{t(button.name)}
						</button>
					)
				);
			})}
			{canDelete && (
				<button type="button" className="btn-outline" disabled={isSaving} onClick={onDelete}>
					{t('common.delete')}
				</button>
			)}
		</div>
	);
};

export default AdminBookingActions;
