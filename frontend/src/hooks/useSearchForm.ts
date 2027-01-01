import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cleanFilters, NO_FILTERS, type SearchFilters } from '../utils/accommodationSearch';
import { isPossibleCheckOut } from '../utils/bookingRules';
import { CITIES, typeTranslations } from '../utils/translations';

/** What has to be corrected before the search: the field without a date, or the two prices. */
export type SearchProblem = 'checkIn' | 'checkOut' | 'price';

const findProblem = (draft: SearchFilters): SearchProblem | null => {
	const { checkIn, checkOut, minDailyRate, maxDailyRate } = draft;
	if (Boolean(checkIn) !== Boolean(checkOut)) return checkIn ? 'checkOut' : 'checkIn';
	const isMixedUp = minDailyRate && maxDailyRate && Number(minDailyRate) > Number(maxDailyRate);
	return isMixedUp ? 'price' : null;
};

/** What the visitor chooses before pressing the button. Follows `applied` when the address changes. */
export const useSearchForm = (
	onSearch: (filters: SearchFilters) => void,
	applied: SearchFilters = NO_FILTERS,
) => {
	const { t } = useTranslation();
	const [draft, setDraft] = useState(applied);
	const [problem, setProblem] = useState<SearchProblem | null>(null);
	useEffect(() => {
		setDraft(applied);
		setProblem(null);
	}, [applied]);

	const change = (name: keyof SearchFilters, value: string) => {
		setProblem(null);
		setDraft((prev) => {
			const next = { ...prev, [name]: value };
			const { checkIn, checkOut } = next;
			const isLost = checkIn && checkOut && !isPossibleCheckOut(checkIn, checkOut);
			return isLost ? { ...next, checkOut: '' } : next;
		});
	};

	const search = (filters: SearchFilters) => {
		const clean = cleanFilters(filters);
		setDraft(clean);
		setProblem(null);
		onSearch(clean);
	};

	return {
		draft,
		change,
		problem,
		/** Returns what has stopped the search. */
		submit: (e: FormEvent): SearchProblem | null => {
			e.preventDefault();
			const found = findProblem(draft);
			if (found) setProblem(found);
			else search(draft);
			return found;
		},
		reset: () => search(NO_FILTERS),
		cityOptions: CITIES.map(({ value, i18nKey }) => ({ value, label: t(i18nKey) })),
		typeOptions: Object.entries(typeTranslations).map(([value, { i18nKey, icon }]) => ({
			value,
			label: t(i18nKey),
			icon,
		})),
	};
};
