import { useTranslation } from 'react-i18next';
import { SEARCH_AMENITIES } from '../../utils/accommodationSearch';
import { mapAmenity } from '../../utils/translations';

type AmenityFilterProps = {
	/** The chosen names with commas between them. */
	value: string;
	onChange: (value: string) => void;
};

const AmenityFilter = ({ value, onChange }: AmenityFilterProps) => {
	const { t } = useTranslation();
	const chosen = value.split(',').filter(Boolean);
	const toggle = (amenity: string, isChosen: boolean) => {
		const others = chosen.filter((name) => name !== amenity);
		onChange((isChosen ? [...others, amenity] : others).join(','));
	};

	return (
		<fieldset className="filter-amenities">
			<legend>{t('accommodations.amenities')}</legend>
			{SEARCH_AMENITIES.map((amenity) => (
				<label key={amenity}>
					<input
						type="checkbox"
						checked={chosen.includes(amenity)}
						onChange={(e) => toggle(amenity, e.target.checked)}
					/>
					{mapAmenity(amenity, t).label}
				</label>
			))}
		</fieldset>
	);
};

export default AmenityFilter;
