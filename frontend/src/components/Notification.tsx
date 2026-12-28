import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { translateApiError } from '../utils/translateApiError';
import '../styles/components/_notifications.scss';

type NotificationProps = {
	message: string;
	type?: string;
	duration?: number;
	onClose?: () => void;
};

const Notification = ({
	message,
	type = 'success',
	duration = 3000,
	onClose,
}: NotificationProps) => {
	const { t } = useTranslation();
	const [visible, setVisible] = useState(true);

	// An error stays until it is read and closed
	const closesByItself = type !== 'danger';

	useEffect(() => {
		if (!closesByItself) return;
		const timer = setTimeout(() => {
			setVisible(false);
			onClose?.();
		}, duration);

		return () => clearTimeout(timer);
	}, [closesByItself, duration, onClose]);

	if (!visible || !message) return null;

	const notificationClass = `notification notification-${type}`;

	return (
		<div className={`${notificationClass}`} role="alert" aria-live="assertive" aria-atomic="true">
			<span>{translateApiError(message, t)}</span>
			<button
				type="button"
				className="close-btn"
				onClick={() => {
					setVisible(false);
					onClose?.();
				}}
			>
				×
			</button>
		</div>
	);
};

export default Notification;
