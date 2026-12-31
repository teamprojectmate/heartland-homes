import { uk } from 'date-fns/locale/uk';
import DatePicker, { registerLocale } from 'react-datepicker';
import { useTranslation } from 'react-i18next';
import { fromDateKey, toDateKey } from '../utils/bookingDates';

import 'react-datepicker/dist/react-datepicker.css';

registerLocale('uk', uk);

/** The first one is shown; the others are only read, otherwise 05.02 typed by hand becomes 2 May. */
const DATE_FORMATS = [
	'dd MMM yyyy',
	'dd.MM.yyyy',
	'dd/MM/yyyy',
	'dd-MM-yyyy',
	'dd MM yyyy',
	'yyyy-MM-dd',
];

type DayFieldProps = {
	id: string;
	label: string;
	className: string;
	inputClassName: string;
	/** 'yyyy-MM-dd', or empty */
	value: string;
	onChange: (day: string) => void;
	minDate: Date;
	maxDate: Date;
	excludeDates?: Date[];
	/** The edge of the field from which the calendar opens: it is wider than a narrow field */
	calendarFrom?: 'start' | 'end';
	error?: string;
	/** The id of a message elsewhere that says what is wrong with this field */
	hintId?: string;
};

const DayField = ({
	id,
	label,
	className,
	inputClassName,
	value,
	onChange,
	minDate,
	maxDate,
	excludeDates,
	calendarFrom = 'start',
	error,
	hintId,
}: DayFieldProps) => {
	const { t, i18n } = useTranslation();

	return (
		<div className={className}>
			<label htmlFor={id}>{label}</label>
			<DatePicker
				id={id}
				className={inputClassName}
				selected={value ? fromDateKey(value) : null}
				onChange={(date: Date | null) => onChange(date ? toDateKey(date) : '')}
				minDate={minDate}
				maxDate={maxDate}
				excludeDates={excludeDates}
				popperPlacement={`bottom-${calendarFrom}`}
				locale={i18n.language === 'uk' ? 'uk' : 'en'}
				dateFormat={DATE_FORMATS}
				placeholderText={t('booking.datePlaceholder')}
				autoComplete="off"
				ariaInvalid={hintId && 'true'}
				ariaDescribedBy={hintId}
			/>
			{error && <span className="form-error">{error}</span>}
		</div>
	);
};

export default DayField;
