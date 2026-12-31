import type { UseFormRegisterReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { Accommodation } from '../../types';
import { INPUT_LIMITS } from '../../validation/limits';

type GuestsFieldProps = {
	maxGuests: Accommodation['maxGuests'];
	field: UseFormRegisterReturn<'guests'>;
};

const GuestsField = ({ maxGuests, field }: GuestsFieldProps) => {
	const { t } = useTranslation();
	// The API of the previous version does not know guests
	if (maxGuests === undefined) return null;
	return (
		<div className="form-group">
			<label htmlFor="booking-guests">
				{maxGuests ? t('booking.guestsUpTo', { max: maxGuests }) : t('booking.guests')}
			</label>
			<select id="booking-guests" {...field}>
				{Array.from({ length: maxGuests ?? INPUT_LIMITS.guests }, (_, index) => index + 1).map(
					(count) => (
						<option key={count} value={count}>
							{count}
						</option>
					),
				)}
			</select>
		</div>
	);
};

export default GuestsField;
