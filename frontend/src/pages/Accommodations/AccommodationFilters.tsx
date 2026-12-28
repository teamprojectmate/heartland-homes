import { Filter, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import OptionSelect from '../../components/selects/OptionSelect';
import { useSearchForm } from '../../hooks/useSearchForm';
import type { SearchFilters } from '../../utils/accommodationSearch';

import '../../styles/components/_buttons.scss';
import '../../styles/components/accommodation/_accommodation-filters.scss';

type AccommodationFiltersProps = {
	/** The filters of the address. */
	applied: SearchFilters;
	onApply: (filters: SearchFilters) => void;
};

const PRICES = [
	{
		id: 'filter-minRate',
		name: 'minDailyRate',
		labelKey: 'filters.priceFrom',
		hintKey: 'common.min',
	},
	{
		id: 'filter-maxRate',
		name: 'maxDailyRate',
		labelKey: 'filters.priceTo',
		hintKey: 'common.max',
	},
] as const;

const AccommodationFilters = ({ applied, onApply }: AccommodationFiltersProps) => {
	const { t } = useTranslation();
	const form = useSearchForm(onApply, applied);
	const { draft, change } = form;

	return (
		<section className="filters-section">
			<form onSubmit={form.submit} className="filter-bar">
				<OptionSelect
					look="filter"
					id="filter-city"
					label={t('accommodationForm.city')}
					anyLabel={t('searchForm.anyCity')}
					value={draft.city}
					options={form.cityOptions}
					onChange={(value) => change('city', value)}
				/>
				<OptionSelect
					look="filter"
					id="filter-type"
					label={t('searchForm.type')}
					anyLabel={t('common.any')}
					value={draft.type}
					options={form.typeOptions}
					onChange={(value) => change('type', value)}
				/>
				{PRICES.map(({ id, name, labelKey, hintKey }) => (
					<div key={name} className="filter-field filter-price">
						<label htmlFor={id}>{t(labelKey)}</label>
						<input
							id={id}
							type="number"
							min={0}
							step="any"
							name={name}
							value={draft[name]}
							onChange={(e) => change(name, e.target.value)}
							className="filter-input"
							placeholder={`${t('common.currencySymbol')} ${t(hintKey)}`}
						/>
					</div>
				))}

				<div className="filter-actions">
					<button className="btn-filter-apply" type="submit">
						<Filter size={16} />
						<span className="btn-label">{t('filters.apply')}</span>
					</button>
					{Object.values(draft).some(Boolean) && (
						<button
							className="btn-filter-reset"
							type="button"
							aria-label={t('filters.reset')}
							onClick={form.reset}
						>
							<RotateCcw size={14} />
						</button>
					)}
				</div>
			</form>
		</section>
	);
};

export default AccommodationFilters;
