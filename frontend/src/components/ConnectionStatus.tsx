import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { getConnectionStatus, subscribeToConnectionStatus } from '../api/connectionStatus';

/** One line for the whole site: why the page is still waiting. */
const ConnectionStatus = () => {
	const { t } = useTranslation();
	const status = useSyncExternalStore(subscribeToConnectionStatus, getConnectionStatus);

	return (
		<div className="connection-status" role="status">
			{status !== 'ok' && <p className="connection-status-text">{t(`connection.${status}`)}</p>}
		</div>
	);
};

export default ConnectionStatus;
