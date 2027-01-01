import { useTranslation } from 'react-i18next';
import { useMapEvents, ZoomControl } from 'react-leaflet';

/** The buttons of a map in the language of the page: Leaflet has them only in English. */
const MapControls = () => {
	const { t, i18n } = useTranslation();
	useMapEvents({
		popupopen: ({ popup }) => {
			const closeButton = popup.getElement()?.querySelector('.leaflet-popup-close-button');
			closeButton?.setAttribute('aria-label', t('common.close'));
		},
	});

	// Leaflet reads the names only once
	return (
		<ZoomControl
			key={i18n.language}
			zoomInTitle={t('map.zoomIn')}
			zoomOutTitle={t('map.zoomOut')}
		/>
	);
};

export default MapControls;
