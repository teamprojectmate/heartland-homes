import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchForm } from '../hooks/useSearchForm';
import type { SearchFilters } from '../utils/accommodationSearch';
import SearchRow from './SearchRow';
import '../styles/components/_forms.scss';
import '../styles/components/_buttons.scss';
import '../styles/components/_searchForm.scss';

type SearchFormProps = {
	onSearch: (filters: SearchFilters) => void;
};

const SearchForm = ({ onSearch }: SearchFormProps) => {
	const { t } = useTranslation();
	const form = useSearchForm(onSearch);

	return (
		<form onSubmit={form.submit} className="search-form-container">
			<SearchRow form={form} look="search" />
			<button className="btn-primary" type="submit">
				{t('searchForm.search')}
			</button>
		</form>
	);
};

export default React.memo(SearchForm);
