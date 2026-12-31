import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cleanFilters, NO_FILTERS, type SearchFilters } from '../utils/accommodationSearch';
import { isPossibleCheckOut } from '../utils/bookingRules';
import { CITIES, typeTranslations } from '../utils/translations';

/** What the visitor chooses before pressing the button. Follows `applied` when the address changes. */
export const useSearchForm = (
	onSearch: (filters: SearchFilters) => void,
	applied: SearchFilters = NO_FILTERS,
) => {
	const { t } = useTranslation();
	const [draft, setDraft] = useState(applied);
	const [missingDate, setMissingDate] = useState<'checkIn' | 'checkOut' | null>(null);
	useEffect(() => {
		setDraft(applied);
		setMissingDate(null);
	}, [applied]);

	const change = (name: keyof SearchFilters, value: string) => {
		setMissingDate(null);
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
		setMissingDate(null);
		onSearch(clean);
	};

	return {
		draft,
		change,
		missingDate,
		submit: (e: FormEvent) => {
			e.preventDefault();
			if (Boolean(draft.checkIn) === Boolean(draft.checkOut)) search(draft);
			else setMissingDate(draft.checkIn ? 'checkOut' : 'checkIn');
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
