import { useId } from 'react';
import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { SEARCH_AMENITIES } from '../../utils/accommodationSearch';
import type { ListingFormData } from '../../utils/listingForm';
import { mapAmenity } from '../../utils/translations';
import FormField from './FormField';
import FormSection from './FormSection';

const AmenitiesSection = () => {
	const { t } = useTranslation();
	const errorId = useId();
	const { register, formState } = useFormContext<ListingFormData>();
	const message = formState.errors.amenities?.message;

	return (
		<FormSection title={t('accommodations.amenities')}>
			<fieldset aria-describedby={message ? errorId : undefined}>
				<legend className="listing-hint">{t('listingForm.amenitiesHint')}</legend>
				<div className="listing-amenities">
					{SEARCH_AMENITIES.map((amenity) => (
						<label key={amenity}>
							{/* One amenity is enough, in a box or in the field: both are checked together */}
							<input
								type="checkbox"
								value={amenity}
								{...register('amenities', { deps: ['otherAmenities'] })}
							/>
							{mapAmenity(amenity, t).label}
						</label>
					))}
				</div>
				{message && (
					<span id={errorId} className="form-error">
						{t(message)}
					</span>
				)}
			</fieldset>
			<FormField
				name="otherAmenities"
				label={t('listingForm.otherAmenities')}
				hint={t('listingForm.otherAmenitiesHint')}
				rules={{ deps: ['amenities'] }}
			/>
		</FormSection>
	);
};

export default AmenitiesSection;
