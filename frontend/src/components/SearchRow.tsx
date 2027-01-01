import { addDays } from 'date-fns';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { useSearchForm } from '../hooks/useSearchForm';
import { fromDateKey } from '../utils/bookingDates';
import { checkInLimits, lastCheckOut, MAX_NIGHTS } from '../utils/bookingRules';
import { INPUT_LIMITS } from '../validation/limits';
import DayField from './DayField';
import OptionSelect from './selects/OptionSelect';

type SearchRowProps = {
	form: ReturnType<typeof useSearchForm>;
	look: keyof typeof LOOKS;
};

const LOOKS = {
	search: { field: 'search-input-group', input: 'form-control' },
	filter: { field: 'filter-field', input: 'filter-input' },
};

export const SEARCH_HINT_ID = 'search-hint';

const HINTS = {
	checkIn: 'searchForm.noCheckIn',
	checkOut: 'searchForm.noCheckOut',
	price: 'filters.pricesMixedUp',
};

/** City, dates and guests: the same on the home page and over the list. */
const SearchRow = ({ form, look }: SearchRowProps) => {
	const { t } = useTranslation();
	const { draft, change, problem, cityOptions } = form;
	const { field, input } = LOOKS[look];
	const { first, last } = checkInLimits(new Date());
	const checkIn = draft.checkIn ? fromDateKey(draft.checkIn) : null;

	// On a phone the open filters push it under the screen
	const hintRef = useRef<HTMLParagraphElement>(null);
	useEffect(() => {
		if (problem) hintRef.current?.scrollIntoView({ block: 'nearest' });
	}, [problem]);

	return (
		<>
			<OptionSelect
				look={look}
				id="search-city"
				label={t('searchForm.city')}
				anyLabel={t('searchForm.anyCity')}
				value={draft.city}
				options={cityOptions}
				onChange={(value) => change('city', value)}
			/>
			<DayField
				id="search-check-in"
				label={t('searchForm.checkIn')}
				className={field}
				inputClassName={input}
				value={draft.checkIn}
				onChange={(day) => change('checkIn', day)}
				minDate={first}
				maxDate={last}
				hintId={problem === 'checkIn' ? SEARCH_HINT_ID : undefined}
			/>
			<DayField
				id="search-check-out"
				label={t('searchForm.checkOut')}
				className={field}
				inputClassName={input}
				value={draft.checkOut}
				onChange={(day) => change('checkOut', day)}
				minDate={addDays(checkIn ?? first, 1)}
				maxDate={checkIn ? lastCheckOut(checkIn, []) : addDays(last, MAX_NIGHTS)}
				calendarFrom="end"
				hintId={problem === 'checkOut' ? SEARCH_HINT_ID : undefined}
			/>
			<div className={field}>
				<label htmlFor="search-guests">{t('searchForm.guests')}</label>
				<input
					id="search-guests"
					type="number"
					min={1}
					max={INPUT_LIMITS.guests}
					placeholder={t('searchForm.howMany')}
					className={input}
					value={draft.guests}
					onChange={(e) => change('guests', e.target.value)}
				/>
			</div>
			{problem && (
				<p ref={hintRef} id={SEARCH_HINT_ID} className="search-hint" role="alert">
					{t(HINTS[problem])}
				</p>
			)}
		</>
	);
};

export default SearchRow;
