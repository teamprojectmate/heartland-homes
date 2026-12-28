import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cleanFilters, NO_FILTERS, type SearchFilters } from '../utils/accommodationSearch';
import { CITIES, typeTranslations } from '../utils/translations';

/** What the visitor chooses before pressing the button. Follows `applied` when the address changes. */
export const useSearchForm = (
	onSearch: (filters: SearchFilters) => void,
	applied: SearchFilters = NO_FILTERS,
) => {
	const { t } = useTranslation();
	const [draft, setDraft] = useState(applied);
	useEffect(() => setDraft(applied), [applied]);

	const change = (name: keyof SearchFilters, value: string) =>
		setDraft((prev) => ({ ...prev, [name]: value }));

	const search = (filters: SearchFilters) => {
		const clean = cleanFilters(filters);
		setDraft(clean);
		onSearch(clean);
	};

	return {
		draft,
		change,
		submit: (e: FormEvent) => {
			e.preventDefault();
			search(draft);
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
