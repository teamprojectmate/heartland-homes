import { useTranslation } from 'react-i18next';
import '../../styles/components/_status-select.scss';

import { getAccommodationStatusLabels, getBookingStatusLabels } from '../../utils/statusLabels';

// function to normalize keys to css classes
const normalizeClass = (value: string) =>
	value ? value.toLowerCase().replace(/_/g, '-').replace(/\s+/g, '-') : '';

type StatusSelectProps = {
	/** The name of the field, for a screen reader */
	label: string;
	value: string;
	onChange: (value: string) => void;
	type: 'booking' | 'accommodation';
	/** Shown, but cannot be chosen */
	closedOptions?: string[];
};

const StatusSelect = ({ label, value, onChange, type, closedOptions }: StatusSelectProps) => {
	const { t } = useTranslation();
	const options = type === 'booking' ? getBookingStatusLabels(t) : getAccommodationStatusLabels(t);

	return (
		<select
			aria-label={label}
			value={value}
			onChange={(e) => onChange(e.target.value)}
			className={`status-select ${normalizeClass(value)}`}
		>
			{Object.entries(options).map(([key, { text }]) => (
				<option key={key} value={key} disabled={closedOptions?.includes(key)}>
					{text}
				</option>
			))}
		</select>
	);
};

export default StatusSelect;
