import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { createAccommodation } from '../../api/accommodations/accommodationService';
import MapPicker from '../../components/MapPicker';
import Notification from '../../components/Notification';
import { useUnsavedChangesWarning } from '../../hooks/useUnsavedChangesWarning';
import { getApiErrorMessage, parseAmenities } from '../../utils/accommodationPayload';
import { buildLocation } from '../../utils/addressNormalization';
import { type AccommodationFormData, accommodationSchema } from '../../validation/schemas';

const SUCCESS_REDIRECT_DELAY_MS = 1500;
// The length of the whole address is told under the street
const ADDRESS_PART = { deps: ['street' as const] };

const CreateAccommodation = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();

	const {
		register,
		handleSubmit,
		setValue,
		watch,
		formState: { errors, isDirty },
	} = useForm<AccommodationFormData>({
		resolver: zodResolver(accommodationSchema),
		defaultValues: {
			name: '',
			type: 'HOUSE',
			region: '',
			city: '',
			street: '',
			houseNumber: '',
			apartment: '',
			size: '',
			latitude: '',
			longitude: '',
			amenities: '',
			dailyRate: '',
			image: '',
		},
	});

	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState<string | null>(null);

	// Show the success message briefly, then go to the list; the timer is cleared if the user leaves first
	useEffect(() => {
		if (!success) return;
		const timer = setTimeout(() => navigate('/my-accommodations'), SUCCESS_REDIRECT_DELAY_MS);
		return () => clearTimeout(timer);
	}, [success, navigate]);
	const [loading, setLoading] = useState(false);
	useUnsavedChangesWarning(isDirty);

	const handleMapSelect = ({ latitude, longitude }: { latitude: string; longitude: string }) => {
		setValue('latitude', latitude, { shouldValidate: true });
		setValue('longitude', longitude, { shouldValidate: true });
	};

	const onSubmit = async (formData: AccommodationFormData) => {
		setLoading(true);
		setError(null);

		try {
			const location = buildLocation({
				region: formData.region,
				city: formData.city,
				street: formData.street,
				houseNumber: formData.houseNumber,
				apartment: formData.apartment,
			});

			const payload = {
				name: (formData.name || '').trim(),
				type: formData.type,
				location,
				city: (formData.city || '').trim(),
				size: (formData.size || '—').trim(),
				latitude: String(formData.latitude || ''),
				longitude: String(formData.longitude || ''),
				amenities: parseAmenities(formData.amenities || ''),
				dailyRate: Number(formData.dailyRate),
				image: (formData.image || '').trim(),
			};

			await createAccommodation(payload);
			setSuccess(t('accommodations.createdSuccess'));
		} catch (err: unknown) {
			setError(getApiErrorMessage(err, t('accommodations.errorCreating')));
		} finally {
			setLoading(false);
		}
	};

	const latValue = watch('latitude');
	const lngValue = watch('longitude');
	const lat = Number(latValue);
	const lng = Number(lngValue);
	const hasPoint =
		Number.isFinite(lat) && Number.isFinite(lng) && latValue !== '' && lngValue !== '';

	return (
		<div className="container page">
			<form onSubmit={handleSubmit(onSubmit)} className="admin-form">
				<h1>{t('accommodations.createTitle')}</h1>
				{error && <Notification message={error} type="danger" />}
				{success && <Notification message={success} type="success" />}

				<div className="form-group">
					<label htmlFor="create-name">{t('accommodationForm.name')}</label>
					<input id="create-name" {...register('name')} />
					{errors.name && <span className="form-error">{t(errors.name.message ?? '')}</span>}
				</div>

				<div className="form-group">
					<label htmlFor="create-type">{t('accommodationForm.type')}</label>
					<select id="create-type" {...register('type')}>
						<option value="HOUSE">{t('accommodationType.house')}</option>
						<option value="APARTMENT">{t('accommodationType.apartment')}</option>
						<option value="HOTEL">{t('accommodationType.hotel')}</option>
						<option value="VACATION_HOME">{t('accommodationType.vacationHome')}</option>
						<option value="HOSTEL">{t('accommodationType.hostel')}</option>
					</select>
					{errors.type && <span className="form-error">{t(errors.type.message ?? '')}</span>}
				</div>

				<div className="form-group">
					<label htmlFor="create-region">{t('accommodationForm.region')}</label>
					<input id="create-region" {...register('region', ADDRESS_PART)} />
				</div>

				<div className="form-group">
					<label htmlFor="create-city">{t('accommodationForm.city')}</label>
					<input id="create-city" {...register('city', ADDRESS_PART)} />
					{errors.city && <span className="form-error">{t(errors.city.message ?? '')}</span>}
				</div>

				<div className="form-group">
					<label htmlFor="create-street">{t('accommodationForm.street')}</label>
					<input id="create-street" {...register('street')} />
					{errors.street && <span className="form-error">{t(errors.street.message ?? '')}</span>}
				</div>

				<div className="form-group">
					<label htmlFor="create-houseNumber">{t('accommodationForm.houseNumber')}</label>
					<input id="create-houseNumber" {...register('houseNumber', ADDRESS_PART)} />
				</div>

				<div className="form-group">
					<label htmlFor="create-apartment">{t('accommodationForm.apartment')}</label>
					<input id="create-apartment" {...register('apartment', ADDRESS_PART)} />
				</div>

				<div className="form-group">
					<label htmlFor="create-size">{t('accommodationForm.bedroomCount')}</label>
					<input id="create-size" {...register('size')} />
					{errors.size && <span className="form-error">{t(errors.size.message ?? '')}</span>}
				</div>

				<div className="form-group">
					<span>{t('accommodationForm.selectLocation')}</span>
					<MapPicker position={hasPoint ? { lat, lng } : null} onSelect={handleMapSelect} />
					{(errors.latitude || errors.longitude) && (
						<span className="form-error">
							{t((errors.latitude ?? errors.longitude)?.message ?? '')}
						</span>
					)}
					{hasPoint && (
						<p>{t('common.selectedCoordinates', { lat: String(lat), lng: String(lng) })}</p>
					)}
				</div>

				<div className="form-group">
					<label htmlFor="create-amenities">{t('accommodationForm.amenitiesLabel')}</label>
					<input
						id="create-amenities"
						placeholder={t('accommodationForm.amenitiesPlaceholder')}
						{...register('amenities')}
					/>
					{errors.amenities && (
						<span className="form-error">{t(errors.amenities.message ?? '')}</span>
					)}
				</div>

				<div className="form-group">
					<label htmlFor="create-dailyRate">{t('accommodationForm.dailyRate')}</label>
					<input type="number" id="create-dailyRate" step="any" {...register('dailyRate')} />
					{errors.dailyRate && (
						<span className="form-error">{t(errors.dailyRate.message ?? '')}</span>
					)}
				</div>

				<div className="form-group">
					<label htmlFor="create-image">{t('accommodationForm.imageUrl')}</label>
					<input
						id="create-image"
						placeholder="https://example.com/image.jpg"
						{...register('image')}
					/>
					{errors.image && <span className="form-error">{t(errors.image.message ?? '')}</span>}
				</div>

				<button
					type="submit"
					className={`btn-primary ${loading ? 'btn-loading' : ''}`}
					disabled={loading}
				>
					{loading ? t('common.creating') : t('common.create')}
				</button>
			</form>
		</div>
	);
};

export default CreateAccommodation;
