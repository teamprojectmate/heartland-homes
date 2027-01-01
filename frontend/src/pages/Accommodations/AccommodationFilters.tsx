import { Filter, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import SearchRow, { SEARCH_HINT_ID } from '../../components/SearchRow';
import OptionSelect from '../../components/selects/OptionSelect';
import { useSearchForm } from '../../hooks/useSearchForm';
import { chosenMore, cleanFilters, type SearchFilters } from '../../utils/accommodationSearch';
import { INPUT_LIMITS } from '../../validation/limits';
import AmenityFilter from './AmenityFilter';

import '../../styles/components/_buttons.scss';
import '../../styles/components/accommodation/_accommodation-filters.scss';

type AccommodationFiltersProps = {
	/** The filters of the address. */
	applied: SearchFilters;
	onApply: (filters: SearchFilters) => void;
	/** After `onApply` without filters: the pressed button is gone. */
	onReset: () => void;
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

const MoreFilters = ({ form }: { form: ReturnType<typeof useSearchForm> }) => {
	const { t } = useTranslation();
	const { draft, change, typeOptions, problem } = form;

	const priceHint = problem === 'price' ? SEARCH_HINT_ID : undefined;

	return (
		<div className="filter-more" id="more-filters">
			<OptionSelect
				look="filter"
				id="filter-type"
				label={t('searchForm.type')}
				anyLabel={t('common.any')}
				value={draft.type}
				options={typeOptions}
				onChange={(value) => change('type', value)}
			/>
			{PRICES.map(({ id, name, labelKey, hintKey }) => (
				<div key={name} className="filter-field">
					<label htmlFor={id}>{t(labelKey)}</label>
					<input
						id={id}
						type="number"
						min={0}
						step="any"
						value={draft[name]}
						aria-invalid={Boolean(priceHint)}
						aria-describedby={priceHint}
						onChange={(e) => change(name, e.target.value)}
						className="filter-input"
						placeholder={`${t('common.currencySymbol')} ${t(hintKey)}`}
					/>
				</div>
			))}
			<div className="filter-field">
				<label htmlFor="filter-bedrooms">{t('filters.bedrooms')}</label>
				<input
					id="filter-bedrooms"
					type="number"
					min={1}
					max={INPUT_LIMITS.bedrooms}
					value={draft.bedrooms}
					onChange={(e) => change('bedrooms', e.target.value)}
					className="filter-input"
					placeholder={t('searchForm.howMany')}
				/>
			</div>
			<AmenityFilter value={draft.amenities} onChange={(value) => change('amenities', value)} />
		</div>
	);
};

const AccommodationFilters = ({ applied, onApply, onReset }: AccommodationFiltersProps) => {
	const { t } = useTranslation();
	const form = useSearchForm(onApply, applied);
	const appliedMore = chosenMore(applied);
	const [isMoreOpen, setIsMoreOpen] = useState(appliedMore.length > 0);
	const isMoreChanged = String(chosenMore(cleanFilters(form.draft))) !== String(appliedMore);

	const handleSubmit = (e: FormEvent) => {
		// The prices to correct can be hidden
		if (form.submit(e) === 'price') setIsMoreOpen(true);
	};

	return (
		<section className="filters-section">
			<form onSubmit={handleSubmit} className="filter-bar">
				<SearchRow form={form} look="filter" />
				<button
					type="button"
					className="btn-filter-more"
					aria-expanded={isMoreOpen}
					aria-controls={isMoreOpen ? 'more-filters' : undefined}
					onClick={() => setIsMoreOpen((wasOpen) => !wasOpen)}
				>
					<SlidersHorizontal size={14} />
					{t(isMoreOpen ? 'filters.hide' : 'filters.more')}
					{!isMoreOpen && appliedMore.length > 0 && ` (${appliedMore.length})`}
					{!isMoreOpen && isMoreChanged && (
						<>
							{' '}
							<span className="filter-dot" role="img" aria-label={t('filters.notApplied')} />
						</>
					)}
				</button>
				{isMoreOpen && <MoreFilters form={form} />}
				<div className="filter-actions">
					<button className="btn-filter-apply" type="submit">
						<Filter size={16} />
						<span className="btn-label">{t('filters.apply')}</span>
					</button>
					{Object.values(form.draft).some(Boolean) && (
						<button
							className="btn-filter-reset"
							type="button"
							aria-label={t('filters.reset')}
							onClick={() => {
								form.reset();
								onReset();
							}}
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
