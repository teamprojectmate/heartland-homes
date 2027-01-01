import { useTranslation } from 'react-i18next';
import { createAccommodation } from '../../api/accommodations/accommodationService';
import ListingForm from '../../components/listing/ListingForm';

const CreateAccommodation = () => {
	const { t } = useTranslation();

	return (
		<div className="account-page">
			<div className="admin-heading">
				<h1>{t('accommodations.createTitle')}</h1>
			</div>
			<ListingForm
				save={createAccommodation}
				failed={t('accommodations.errorCreating')}
				listPath="/my-accommodations"
				isReviewed
			/>
		</div>
	);
};

export default CreateAccommodation;
