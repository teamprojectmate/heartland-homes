import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../../utils/accommodationPayload';
import ErrorState from '../ErrorState';
import PaymentCard from './PaymentCard';

type PaymentLoadErrorProps = {
	error: unknown;
	onRetry?: () => void;
};

const PaymentLoadError = ({ error, onRetry }: PaymentLoadErrorProps) => {
	const { t } = useTranslation();
	return (
		<PaymentCard>
			<ErrorState message={getApiErrorMessage(error, t('payment.loadError'))} onRetry={onRetry} />
			<Link to="/my-bookings" className="payment-button">
				{t('payment.backToBookings')}
			</Link>
		</PaymentCard>
	);
};

export default PaymentLoadError;
