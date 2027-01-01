import { useTranslation } from 'react-i18next';
import { typeTranslations } from '../../utils/translations';
import FormField from './FormField';
import FormSection from './FormSection';

/** `areaText`: the saved area, when it is not a number. */
const MainSection = ({ areaText }: { areaText: string | null }) => {
	const { t } = useTranslation();

	return (
		<FormSection title={t('listingForm.main')}>
			<div className="listing-two">
				<FormField name="nameUk" label={t('listingForm.nameUk')} lang="uk" />
				<FormField
					name="name"
					label={t('listingForm.name')}
					lang="en"
					hint={t('listingForm.nameHint')}
					isRequired
				/>
			</div>
			<div className="listing-two">
				<FormField name="type" label={t('listingForm.type')} isRequired>
					{Object.entries(typeTranslations).map(([type, { i18nKey }]) => (
						<option key={type} value={type}>
							{t(i18nKey)}
						</option>
					))}
				</FormField>
				<FormField
					name="dailyRate"
					label={t('listingForm.dailyRate')}
					inputMode="decimal"
					isRequired
				/>
			</div>
			<div className="listing-numbers">
				<FormField
					name="area"
					label={t('listingForm.area')}
					inputMode="decimal"
					hint={areaText && t('listingForm.areaSaved', { text: areaText })}
				/>
				<FormField name="bedrooms" label={t('listingForm.bedrooms')} inputMode="numeric" />
				<FormField
					name="maxGuests"
					label={t('listingForm.guests')}
					inputMode="numeric"
					hint={t('listingForm.guestsHint')}
					isRequired
				/>
			</div>
		</FormSection>
	);
};

export default MainSection;
