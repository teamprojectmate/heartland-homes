import { type Control, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { BookingFormData } from '../../validation/schemas';
import DayField from '../DayField';

interface BookingDateFieldProps {
	id: string;
	name: 'checkInDate' | 'checkOutDate';
	control: Control<BookingFormData>;
	label: string;
	className: string;
	minDate: Date;
	maxDate: Date;
	excludeDates?: Date[];
	onPick?: (day: string) => void;
}

const BookingDateField = ({ name, control, onPick, ...rest }: BookingDateFieldProps) => {
	const { t } = useTranslation();
	const { field, fieldState } = useController({ name, control });

	const handleChange = (day: string) => {
		field.onChange(day);
		onPick?.(day);
	};

	return (
		<DayField
			{...rest}
			inputClassName="form-control"
			value={field.value}
			onChange={handleChange}
			error={fieldState.error && t(fieldState.error.message ?? '')}
		/>
	);
};

export default BookingDateField;
