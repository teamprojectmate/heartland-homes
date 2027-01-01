import { zodResolver } from '@hookform/resolvers/zod';
import { type FormEvent, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useIsOpenRef } from '../../hooks/useIsOpenRef';
import { useUnsavedForm } from '../../hooks/useUnsavedForm';
import type { Accommodation } from '../../types';
import { getApiErrorMessage } from '../../utils/accommodationPayload';
import {
	type ListingFormData,
	type ListingPayload,
	payloadOf,
	startOf,
} from '../../utils/listingForm';
import { listingSchema } from '../../validation/listingSchema';
import Notification from '../Notification';
import AddressSection from './AddressSection';
import AmenitiesSection from './AmenitiesSection';
import DescriptionSection from './DescriptionSection';
import MainSection from './MainSection';
import PhotosSection from './PhotosSection';

type ListingFormProps = {
	/** Missing: a new listing */
	listing?: Accommodation;
	save: (listing: ListingPayload) => Promise<unknown>;
	/** When the API has not said what is wrong */
	failed: string;
	/** Opens after saving and by «Cancel» */
	listPath: string;
	/** A saved listing waits for a manager */
	isReviewed: boolean;
};

/** The only form of a listing: for a new one, for its owner and for a manager. */
const ListingForm = ({ listing, save, failed, listPath, isReviewed }: ListingFormProps) => {
	const { t, i18n } = useTranslation();
	// Once: a change of the language must not replace what is typed
	const [start] = useState(() => startOf(listing, t, i18n.language));
	const form = useForm<ListingFormData>({
		resolver: zodResolver(listingSchema(start)),
		defaultValues: start.form,
	});
	const { isDirty, isSubmitting } = form.formState;
	const { leaveWindow, leaveSaved } = useUnsavedForm(isDirty);
	const [error, setError] = useState<string | null>(null);
	// The list can need time to open: until then the form is still here, and must not be sent again
	const [isSaved, setIsSaved] = useState(false);
	const isOpenRef = useIsOpenRef();

	// A second press can come before the next render
	const isSavingRef = useRef(false);
	const allowSaving = () => {
		isSavingRef.current = false;
	};
	const submit = form.handleSubmit(async (typed) => {
		setError(null);
		try {
			await save(payloadOf(typed, start));
			if (!isOpenRef.current) return;
			setIsSaved(true);
			leaveSaved(listPath);
		} catch (err: unknown) {
			setError(getApiErrorMessage(err, failed));
			allowSaving();
		}
	}, allowSaving);
	const submitOnce = (event: FormEvent) => {
		event.preventDefault();
		if (isSavingRef.current) return;
		isSavingRef.current = true;
		submit(event);
	};
	const isSaving = isSubmitting || isSaved;

	return (
		<FormProvider {...form}>
			<form onSubmit={submitOnce} className="listing-form" noValidate>
				{error && (
					<div className="listing-error">
						<Notification
							message={error}
							type="danger"
							onClose={() => setError(null)}
							scrollIntoView
						/>
					</div>
				)}
				{isReviewed && <p className="listing-note">{t('listingForm.reviewNote')}</p>}
				<p className="listing-hint">{t('listingForm.requiredNote')}</p>

				<MainSection areaText={start.areaText} />
				<AddressSection savedCity={start.form.city} />
				<AmenitiesSection />
				<DescriptionSection />
				<PhotosSection />

				<div className="account-card listing-bar">
					<button type="submit" className="btn-primary" aria-disabled={isSaving}>
						{isSaving ? t('common.saving') : t('common.save')}
					</button>
					<Link to={listPath} className="btn-outline">
						{t('common.cancel')}
					</Link>
					{isDirty && !isSaved && <p className="account-muted">{t('listingForm.unsaved')}</p>}
				</div>
			</form>
			{leaveWindow}
		</FormProvider>
	);
};

export default ListingForm;
