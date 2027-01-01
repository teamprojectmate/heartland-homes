import { useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { ListingFormData } from '../../utils/listingForm';
import { INPUT_LIMITS, lengthOf } from '../../validation/limits';
import FormField from './FormField';
import FormSection from './FormSection';

const DescriptionSection = () => {
	const { t } = useTranslation();
	const { control } = useFormContext<ListingFormData>();
	const [uk, en] = useWatch({ control, name: ['descriptionUk', 'description'] });
	const counted = (text: string) =>
		t('listingForm.letters', { typed: lengthOf(text.trim()), limit: INPUT_LIMITS.description });

	return (
		<FormSection title={t('accommodations.description')}>
			<div className="listing-two">
				<FormField
					name="descriptionUk"
					label={t('listingForm.inUkrainian')}
					lang="uk"
					hint={counted(uk)}
					isLong
				/>
				<FormField
					name="description"
					label={t('listingForm.inEnglish')}
					lang="en"
					hint={counted(en)}
					isLong
				/>
			</div>
		</FormSection>
	);
};

export default DescriptionSection;
