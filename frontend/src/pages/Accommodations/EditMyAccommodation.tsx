import { useTranslation } from 'react-i18next';
import EditListing from '../../components/listing/EditListing';

const EditMyAccommodation = () => {
	const { t } = useTranslation();

	return (
		<div className="account-page">
			<EditListing title={t('accommodations.editTitle')} list="/my-accommodations" />
		</div>
	);
};

export default EditMyAccommodation;
