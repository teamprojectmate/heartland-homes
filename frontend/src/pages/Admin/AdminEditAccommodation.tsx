import { useTranslation } from 'react-i18next';
import EditListing from '../../components/listing/EditListing';

const AdminEditAccommodation = () => {
	const { t } = useTranslation();

	return <EditListing title={t('accommodations.adminEditTitle')} list="/admin/accommodations" />;
};

export default AdminEditAccommodation;
