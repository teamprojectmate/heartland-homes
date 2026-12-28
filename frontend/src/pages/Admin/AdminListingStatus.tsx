import StatusSelect from '../../components/selects/StatusSelect';
import StatusBadge from '../../components/status/StatusBadge';
import { useDemoRules } from '../../hooks/useDemoRules';
import type { Accommodation } from '../../types';

/** The API does not let a practice listing go back to waiting. */
const CLOSED_FOR_PRACTICE = ['REQUIRES_VERIFICATION'];

type AdminListingStatusProps = {
	listing: Pick<Accommodation, 'id' | 'status' | 'demoKind'>;
	onChange: (id: number, status: string) => void;
};

const AdminListingStatus = ({ listing, onChange }: AdminListingStatusProps) => {
	const { canSetListingStatus } = useDemoRules();

	if (!canSetListingStatus(listing)) {
		return <StatusBadge status={listing.status} context="accommodation" />;
	}

	return (
		<StatusSelect
			type="accommodation"
			value={listing.status}
			onChange={(newStatus) => onChange(listing.id, newStatus)}
			closedOptions={listing.demoKind === 'PRACTICE' ? CLOSED_FOR_PRACTICE : undefined}
		/>
	);
};

export default AdminListingStatus;
