import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { ListingFormData } from '../../utils/listingForm';
import { isPhotoAddress, MAX_PHOTOS } from '../../validation/listingSchema';
import AccommodationImage from '../AccommodationImage';
import { useFormField } from './FormField';
import FormSection from './FormSection';

type PhotoRowProps = {
	index: number;
	total: number;
	onMove: (to: number) => void;
	onRemove: () => void;
};

const PhotoRow = ({ index, total, onMove, onRemove }: PhotoRowProps) => {
	const { t } = useTranslation();
	const { getValues } = useFormContext<ListingFormData>();
	const name = `photos.${index}.url` as const;
	// A half-typed address must not be asked for: the picture follows when the field is left
	const [shownUrl, setShownUrl] = useState(() => getValues(name));
	const { errorText, input } = useFormField(name, {
		onBlur: () => setShownUrl(getValues(name)),
		// The same photo twice is an error of the later row
		deps: Array.from({ length: total }, (_, other) => `photos.${other}.url` as const),
	});
	const number = index + 1;

	// Off, but not `disabled`: the button pressed last must keep the keyboard
	const moveButton = (label: string, to: number, Icon: typeof ArrowUp) => {
		const isOff = to < 0 || to >= total;
		return (
			<button
				type="button"
				className="btn-outline"
				aria-label={label}
				aria-disabled={isOff}
				onClick={() => !isOff && onMove(to)}
			>
				<Icon />
			</button>
		);
	};

	return (
		<li className="listing-photo">
			<AccommodationImage src={isPhotoAddress(shownUrl) ? shownUrl.trim() : null} alt="" />
			<div className="listing-photo-address">
				<input
					type="url"
					inputMode="url"
					placeholder="https://"
					aria-label={t('listingForm.photoAddress', { number })}
					{...input}
				/>
				{errorText}
			</div>
			<div className="listing-photo-actions">
				{moveButton(t('listingForm.photoUp', { number }), index - 1, ArrowUp)}
				{moveButton(t('listingForm.photoDown', { number }), index + 1, ArrowDown)}
				<button
					type="button"
					className="btn-outline"
					aria-label={t('listingForm.photoRemove', { number })}
					onClick={onRemove}
				>
					<X />
				</button>
			</div>
		</li>
	);
};

const PhotosSection = () => {
	const { t } = useTranslation();
	const { control, setFocus } = useFormContext<ListingFormData>();
	const { fields, append, move, remove } = useFieldArray({ control, name: 'photos' });
	const addRef = useRef<HTMLButtonElement>(null);

	const removePhoto = (index: number) => {
		remove(index);
		// The pressed button is gone: the keyboard goes to a photo that stays
		const next = Math.min(index, fields.length - 2);
		requestAnimationFrame(() =>
			next >= 0 ? setFocus(`photos.${next}.url`) : addRef.current?.focus(),
		);
	};

	return (
		<FormSection title={t('accommodations.photo')}>
			<p className="listing-hint">{t('listingForm.photosHint', { limit: MAX_PHOTOS })}</p>
			{fields.length > 0 && (
				<ol className="listing-photos">
					{fields.map(({ id }, index) => (
						<PhotoRow
							key={id}
							index={index}
							total={fields.length}
							onMove={(to) => move(index, to)}
							onRemove={() => removePhoto(index)}
						/>
					))}
				</ol>
			)}
			{fields.length < MAX_PHOTOS && (
				<button
					ref={addRef}
					type="button"
					className="btn-outline listing-add-photo"
					onClick={() => append({ url: '' })}
				>
					<Plus /> {t('listingForm.addPhoto')}
				</button>
			)}
		</FormSection>
	);
};

export default PhotosSection;
