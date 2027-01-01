import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { readDecimal } from '../../utils/decimalInput';
import type { ListingFormData } from '../../utils/listingForm';
import { CITIES, findCity } from '../../utils/translations';
import { INPUT_LIMITS } from '../../validation/limits';
import MapPicker from '../MapPicker';
import FormField from './FormField';
import FormSection from './FormSection';

const MapPoint = () => {
	const { t } = useTranslation();
	const id = useId();
	const { control, setValue } = useFormContext<ListingFormData>();
	const [lat, lng] = useWatch({ control, name: ['latitude', 'longitude'] }).map(readDecimal);
	const isPoint =
		lat !== null &&
		lng !== null &&
		Math.abs(lat) <= INPUT_LIMITS.latitude &&
		Math.abs(lng) <= INPUT_LIMITS.longitude;

	const choose = ({ latitude, longitude }: { latitude: string; longitude: string }) => {
		const options = { shouldDirty: true, shouldValidate: true };
		setValue('latitude', latitude, options);
		setValue('longitude', longitude, options);
	};

	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset would need its own look for one title
		<div role="group" aria-labelledby={id} className="listing-field">
			<span id={id} className="listing-label">
				{t('listingForm.point')}
			</span>
			<div className="listing-map">
				<MapPicker position={isPoint ? { lat, lng } : null} onSelect={choose} />
			</div>
			<span className="listing-hint">{t('listingForm.pointHint')}</span>
			<div className="listing-two">
				<FormField
					name="latitude"
					label={t('listingForm.latitude')}
					rules={{ deps: ['longitude'] }}
				/>
				<FormField
					name="longitude"
					label={t('listingForm.longitude')}
					rules={{ deps: ['latitude'] }}
				/>
			</div>
		</div>
	);
};

/** `savedCity`: kept as a choice when the search does not know it. */
const AddressSection = ({ savedCity }: { savedCity: string }) => {
	const { t } = useTranslation();

	return (
		<FormSection title={t('listingForm.address')}>
			<div className="listing-two">
				<FormField name="city" label={t('listingForm.city')} isRequired>
					<option value="">{t('listingForm.chooseCity')}</option>
					{CITIES.map(({ value, i18nKey }) => (
						<option key={value} value={value}>
							{t(i18nKey)}
						</option>
					))}
					{savedCity && !findCity(savedCity) && <option value={savedCity}>{savedCity}</option>}
				</FormField>
			</div>
			<div className="listing-two">
				<FormField
					name="locationUk"
					label={t('listingForm.locationUk')}
					lang="uk"
					hint={t('listingForm.locationHint')}
				/>
				<FormField name="location" label={t('listingForm.location')} lang="en" />
			</div>
			<MapPoint />
		</FormSection>
	);
};

export default AddressSection;
