import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchForm } from '../hooks/useSearchForm';
import type { SearchFilters } from '../utils/accommodationSearch';
import OptionSelect from './selects/OptionSelect';
import '../styles/components/_forms.scss';
import '../styles/components/_buttons.scss';
import '../styles/components/_searchForm.scss';

type SearchFormProps = {
	onSearch: (filters: SearchFilters) => void;
};

const PRICES = [
	{ name: 'minDailyRate', labelKey: 'searchForm.priceFrom', hintKey: 'common.min' },
	{ name: 'maxDailyRate', labelKey: 'searchForm.priceTo', hintKey: 'common.max' },
] as const;

const SearchForm = ({ onSearch }: SearchFormProps) => {
	const { t } = useTranslation();
	const { draft, change, submit, cityOptions, typeOptions } = useSearchForm(onSearch);

	return (
		<form onSubmit={submit} className="search-form-container">
			<OptionSelect
				look="search"
				id="city"
				label={t('searchForm.city')}
				anyLabel={t('searchForm.anyCity')}
				value={draft.city}
				options={cityOptions}
				onChange={(value) => change('city', value)}
			/>
			<OptionSelect
				look="search"
				id="type-select"
				label={t('searchForm.type')}
				anyLabel={t('searchForm.selectType')}
				value={draft.type}
				options={typeOptions}
				onChange={(value) => change('type', value)}
			/>
			{PRICES.map(({ name, labelKey, hintKey }) => (
				<div key={name} className="search-input-group">
					<label htmlFor={name}>{t(labelKey)}</label>
					<input
						type="number"
						min={0}
						step="any"
						id={name}
						name={name}
						placeholder={`${t('common.currencySymbol')} ${t(hintKey)}`}
						className="form-control"
						value={draft[name]}
						onChange={(e) => change(name, e.target.value)}
					/>
				</div>
			))}
			<button className="btn-primary" type="submit">
				{t('searchForm.search')}
			</button>
		</form>
	);
};

export default React.memo(SearchForm);
