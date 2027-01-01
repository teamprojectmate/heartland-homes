import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { translateApiError } from '../utils/translateApiError';
import '../styles/components/_notifications.scss';

type NotificationProps = {
	message: string;
	type?: string;
	duration?: number;
	onClose?: () => void;
	/** For an answer to a button that can be far below on the page */
	scrollIntoView?: boolean;
};

const Notification = ({
	message,
	type = 'success',
	duration = 3000,
	onClose,
	scrollIntoView = false,
}: NotificationProps) => {
	const { t } = useTranslation();
	const [visible, setVisible] = useState(true);

	// An error, or what a person has to know about their money, stays until it is read and closed
	const closesByItself = type !== 'danger' && type !== 'info';

	useEffect(() => {
		if (!closesByItself) return;
		const timer = setTimeout(() => {
			setVisible(false);
			onClose?.();
		}, duration);

		return () => clearTimeout(timer);
	}, [closesByItself, duration, onClose]);

	// Not the box itself: it slides in from the side, and the page would follow it there
	const placeRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (scrollIntoView) placeRef.current?.scrollIntoView({ block: 'center' });
	}, [scrollIntoView]);

	if (!visible || !message) return null;

	const notificationClass = `notification notification-${type}`;

	return (
		<>
			{scrollIntoView && <div ref={placeRef} />}
			<div className={`${notificationClass}`} role="alert" aria-live="assertive" aria-atomic="true">
				<span>{translateApiError(message, t)}</span>
				<button
					type="button"
					className="close-btn"
					aria-label={t('common.close')}
					onClick={() => {
						setVisible(false);
						onClose?.();
					}}
				>
					×
				</button>
			</div>
		</>
	);
};

export default Notification;
