import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import setupLeaflet from '../utils/leafletConfig';
import { localized, mapCity } from '../utils/translations';
import MapControls from './MapControls';
import 'leaflet/dist/leaflet.css';

setupLeaflet();

const defaultIcon = new L.Icon({
	iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
	iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
	shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
	iconSize: [25, 41],
	iconAnchor: [12, 41],
	popupAnchor: [1, -34],
	shadowSize: [41, 41],
});

const highlightedIcon = new L.Icon({
	iconUrl:
		'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
	iconRetinaUrl:
		'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
	shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
	iconSize: [25, 41],
	iconAnchor: [12, 41],
	popupAnchor: [1, -34],
	shadowSize: [41, 41],
});

type MapItem = {
	id: number;
	latitude: number | null;
	longitude: number | null;
	name?: string;
	city?: string;
	[key: string]: unknown;
};

type BaseMapProps<T extends MapItem> = {
	items?: T[];
	highlightedId?: number | null;
	renderPopup?: (item: T) => React.ReactNode;
};

const BaseMap = <T extends MapItem>({
	items = [],
	highlightedId = null,
	renderPopup,
}: BaseMapProps<T>) => {
	const { t, i18n } = useTranslation();
	const lang = i18n.language;
	const mapRef = useRef<L.Map | null>(null);

	useEffect(() => {
		if (mapRef.current && items.length > 0) {
			const bounds = items
				.filter((acc) => acc.latitude && acc.longitude)
				.map((acc) => [acc.latitude, acc.longitude] as [number, number]);

			if (bounds.length > 0) {
				mapRef.current.fitBounds(bounds, { padding: [50, 50] });
			}
		}
	}, [items]);

	if (!items || items.length === 0) {
		return (
			<div className="map-empty">
				<p>{t('common.noDataForMap')}</p>
			</div>
		);
	}

	const defaultPosition: [number, number] = [
		items[0]?.latitude || 49.0,
		items[0]?.longitude || 31.0,
	];

	return (
		<div style={{ height: '100%', width: '100%' }}>
			<MapContainer
				center={defaultPosition}
				zoom={6}
				scrollWheelZoom={true}
				zoomControl={false}
				style={{ height: '100%', width: '100%' }}
				ref={(mapInstance) => {
					mapRef.current = mapInstance;
				}}
			>
				<MapControls />
				<TileLayer
					url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
					attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
				/>

				{items.map((acc) => {
					if (!acc.latitude || !acc.longitude) return null;

					const isHighlighted = highlightedId && acc.id === highlightedId;
					const name = localized(acc.name, acc.nameUk as string | undefined, lang);

					return (
						<Marker
							// Leaflet reads the name of a pin only once
							key={`${acc.id} ${name}`}
							alt={name || t('accommodations.noName')}
							position={[acc.latitude, acc.longitude]}
							icon={isHighlighted ? highlightedIcon : defaultIcon}
						>
							<Popup>
								{renderPopup ? (
									renderPopup(acc)
								) : (
									<div>
										<strong>{name}</strong>
										<div>{mapCity(acc.city, t)}</div>
									</div>
								)}
							</Popup>
						</Marker>
					);
				})}
			</MapContainer>
		</div>
	);
};

export default BaseMap;
