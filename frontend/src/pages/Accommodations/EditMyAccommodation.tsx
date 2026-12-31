import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import {
	getAccommodationById,
	updateMyAccommodation,
} from '../../api/accommodations/accommodationService';
import ErrorState from '../../components/ErrorState';
import MapPicker from '../../components/MapPicker';
import Notification from '../../components/Notification';
import { useUnsavedChangesWarning } from '../../hooks/useUnsavedChangesWarning';
import { getApiErrorMessage, parseAmenities } from '../../utils/accommodationPayload';
import {
	buildLocation,
	normalizeRegion,
	normalizeStreetOnly,
	stripRegionFromLocation,
} from '../../utils/addressNormalization';
import {
	type EditMyAccommodationFormData,
	editMyAccommodationSchema,
} from '../../validation/schemas';

// The length of the whole address is told under the location
const ADDRESS_PART = { deps: ['location' as const] };

const EditMyAccommodation = () => {
	const { t } = useTranslation();
	const { id } = useParams();
	const navigate = useNavigate();

	const {
		register,
		handleSubmit,
		setValue,
		watch,
		reset,
		formState: { errors, isDirty },
	} = useForm<EditMyAccommodationFormData>({
		resolver: zodResolver(editMyAccommodationSchema),
		defaultValues: {
			name: '',
			type: 'HOUSE',
			region: '',
			city: '',
			location: '',
			size: '',
			latitude: '',
			longitude: '',
			amenities: '',
			dailyRate: '',
			image: '',
		},
	});

	const [loadError, setLoadError] = useState<unknown>(null);
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [dataLoaded, setDataLoaded] = useState(false);
	useUnsavedChangesWarning(isDirty);

	const load = useCallback(() => {
		if (!id) return;
		setLoadError(null);
		getAccommodationById(id)
			.then((data) => {
				const { region, rest } = stripRegionFromLocation(data.location || '');
				const streetOnly = normalizeStreetOnly(rest, data.city || '');
				const amenitiesStr = Array.isArray(data.amenities)
					? data.amenities.join(', ')
					: data.amenities || '';
				reset({
					name: data.name || '',
					type: data.type || 'HOUSE',
					region: region || '',
					city: data.city || '',
					location: streetOnly || '',
					size: String(data.size || ''),
					latitude: String(data.latitude ?? ''),
					longitude: String(data.longitude ?? ''),
					amenities: amenitiesStr,
					dailyRate: String(data.dailyRate ?? ''),
					image: data.image || '',
				});
				setDataLoaded(true);
			})
			.catch((err: unknown) => setLoadError(err));
	}, [id, reset]);

	useEffect(load, [load]);

	const handleMapSelect = ({ latitude, longitude }: { latitude: string; longitude: string }) => {
		setValue('latitude', latitude, { shouldValidate: true });
		setValue('longitude', longitude, { shouldValidate: true });
	};

	const normalizeFormAddress = () => {
		const region = watch('region');
		const city = watch('city');
		const location = watch('location');
		setValue('region', normalizeRegion(region || ''));
		setValue('location', normalizeStreetOnly(location || '', city || ''));
	};

	const onSubmit = async (formData: EditMyAccommodationFormData) => {
		setLoading(true);
		setError(null);

		try {
			const locationFull = buildLocation({
				region: formData.region,
				city: formData.city,
				street: formData.location,
			});

			const payload = {
				name: (formData.name || '').trim(),
				type: formData.type,
				location: locationFull,
				city: (formData.city || '').trim(),
				latitude: String(formData.latitude || ''),
				longitude: String(formData.longitude || ''),
				size: (formData.size || '—').trim(),
				amenities: parseAmenities(formData.amenities || ''),
				dailyRate: Number(formData.dailyRate),
				image: (formData.image || '').trim(),
			};

			if (!id) return;
			await updateMyAccommodation(id, payload);
			navigate('/my-accommodations');
		} catch (err: unknown) {
			setError(getApiErrorMessage(err, t('accommodations.errorUpdating')));
		} finally {
			setLoading(false);
		}
	};

	if (loadError)
		return (
			<ErrorState
				message={getApiErrorMessage(loadError, t('accommodations.errorLoading'))}
				onRetry={load}
			/>
		);
	if (!dataLoaded) return <p>{t('common.loading')}</p>;

	const latValue = watch('latitude');
	const lngValue = watch('longitude');
	const lat = Number(latValue);
	const lng = Number(lngValue);
	const hasPoint =
		Number.isFinite(lat) && Number.isFinite(lng) && latValue !== '' && lngValue !== '';

	return (
		<div className="container page">
			<form onSubmit={handleSubmit(onSubmit)} className="admin-form">
				<h1>{t('accommodations.editTitle')}</h1>
				{error && <Notification message={error} type="danger" />}

				<div className="form-group">
					<label htmlFor="edit-name">{t('accommodationForm.name')}</label>
					<input type="text" id="edit-name" {...register('name')} />
					{errors.name && <span className="form-error">{t(errors.name.message ?? '')}</span>}
				</div>

				<div className="form-group">
					<label htmlFor="edit-type">{t('accommodationForm.type')}</label>
					<select id="edit-type" {...register('type')}>
						<option value="HOUSE">{t('accommodationType.house')}</option>
						<option value="APARTMENT">{t('accommodationType.apartment')}</option>
						<option value="HOTEL">{t('accommodationType.hotel')}</option>
						<option value="VACATION_HOME">{t('accommodationType.vacationHome')}</option>
						<option value="HOSTEL">{t('accommodationType.hostel')}</option>
					</select>
					{errors.type && <span className="form-error">{t(errors.type.message ?? '')}</span>}
				</div>

				<div className="form-group">
					<label htmlFor="edit-region">{t('accommodationForm.region')}</label>
					<input
						type="text"
						id="edit-region"
						placeholder={t('accommodationForm.regionPlaceholder')}
						{...register('region', ADDRESS_PART)}
						onBlur={normalizeFormAddress}
					/>
				</div>

				<div className="form-group">
					<label htmlFor="edit-city">{t('accommodationForm.city')}</label>
					<input
						type="text"
						id="edit-city"
						placeholder="Kyiv"
						{...register('city', ADDRESS_PART)}
						onBlur={normalizeFormAddress}
					/>
					{errors.city && <span className="form-error">{t(errors.city.message ?? '')}</span>}
				</div>

				<div className="form-group">
					<label htmlFor="edit-location">{t('accommodationForm.locationLabel')}</label>
					<input
						type="text"
						id="edit-location"
						placeholder="Main St., 15, apt. 3"
						{...register('location')}
						onBlur={normalizeFormAddress}
					/>
					{errors.location && (
						<span className="form-error">{t(errors.location.message ?? '')}</span>
					)}
				</div>

				<div className="form-group">
					<label htmlFor="edit-size">{t('accommodationForm.bedroomCount')}</label>
					<input type="text" id="edit-size" {...register('size')} />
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
					<label htmlFor="edit-amenities">{t('accommodationForm.amenitiesLabel')}</label>
					<input type="text" id="edit-amenities" {...register('amenities')} />
					{errors.amenities && (
						<span className="form-error">{t(errors.amenities.message ?? '')}</span>
					)}
				</div>

				<div className="form-group">
					<label htmlFor="edit-dailyRate">{t('accommodationForm.dailyRate')}</label>
					<input type="number" step="any" id="edit-dailyRate" {...register('dailyRate')} />
					{errors.dailyRate && (
						<span className="form-error">{t(errors.dailyRate.message ?? '')}</span>
					)}
				</div>

				<div className="form-group">
					<label htmlFor="edit-image">{t('accommodationForm.imageUrl')}</label>
					<input
						type="text"
						id="edit-image"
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
					{loading ? t('common.updating') : t('common.update')}
				</button>
			</form>
		</div>
	);
};

export default EditMyAccommodation;
