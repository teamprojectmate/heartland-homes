import { uk } from 'date-fns/locale/uk';
import DatePicker, { registerLocale } from 'react-datepicker';
import { type Control, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { fromDateKey, toDateKey } from '../../utils/bookingDates';
import type { BookingFormData } from '../../validation/schemas';

import 'react-datepicker/dist/react-datepicker.css';

registerLocale('uk', uk);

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

const BookingDateField = ({
	id,
	name,
	control,
	label,
	className,
	minDate,
	maxDate,
	excludeDates,
	onPick,
}: BookingDateFieldProps) => {
	const { t, i18n } = useTranslation();
	const { field, fieldState } = useController({ name, control });

	const handleChange = (date: Date | null) => {
		const day = date ? toDateKey(date) : '';
		field.onChange(day);
		onPick?.(day);
	};

	return (
		<div className={className}>
			<label htmlFor={id}>{label}</label>
			<DatePicker
				id={id}
				className="form-control"
				selected={field.value ? fromDateKey(field.value) : null}
				onChange={handleChange}
				minDate={minDate}
				maxDate={maxDate}
				excludeDates={excludeDates}
				locale={i18n.language === 'uk' ? 'uk' : 'en'}
				dateFormat="dd MMM yyyy"
				placeholderText={t('booking.datePlaceholder')}
				autoComplete="off"
			/>
			{fieldState.error && <span className="form-error">{t(fieldState.error.message ?? '')}</span>}
		</div>
	);
};

export default BookingDateField;
