import L from 'leaflet';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import setupLeaflet from '../utils/leafletConfig';
import MapControls from './MapControls';
import 'leaflet/dist/leaflet.css';

setupLeaflet();

const defaultIcon = new L.Icon({
	iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
	iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
	shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
	iconSize: [25, 41],
	iconAnchor: [12, 41],
});

interface Coordinates {
	latitude: string;
	longitude: string;
}

interface ClickHandlerProps {
	onSelect: (coords: Coordinates) => void;
}

const ClickHandler = ({ onSelect }: ClickHandlerProps): null => {
	useMapEvents({
		click(e) {
			// A map that is zoomed out shows the world several times, with longitudes over 180
			const { lat, lng } = e.latlng.wrap();
			onSelect({
				latitude: lat.toFixed(6),
				longitude: lng.toFixed(6),
			});
		},
	});
	return null;
};

/** Typed coordinates can be far from the part of the map that is open. */
const KeepInView = ({ lat, lng }: { lat: number; lng: number }): null => {
	const map = useMap();
	useEffect(() => {
		if (!map.getBounds().contains([lat, lng])) map.setView([lat, lng]);
	}, [map, lat, lng]);
	return null;
};

interface MapPickerProps {
	position?: { lat: number; lng: number } | null;
	center?: [number, number];
	zoom?: number;
	height?: number;
	onSelect: (coords: Coordinates) => void;
}

const MapPicker = ({
	position,
	center = [50.45, 30.52],
	zoom = 12,
	height = 300,
	onSelect,
}: MapPickerProps) => {
	const { t } = useTranslation();
	const mapCenter: [number, number] = position ? [position.lat, position.lng] : center;

	return (
		<div style={{ height, width: '100%' }}>
			<MapContainer
				center={mapCenter}
				zoom={zoom}
				zoomControl={false}
				style={{ height: '100%', width: '100%' }}
			>
				<MapControls />
				<TileLayer
					url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
					attribution="&copy; OpenStreetMap contributors"
				/>
				<ClickHandler onSelect={onSelect} />
				{position && (
					<Marker
						// Leaflet reads the name of a pin only once
						key={t('listingForm.point')}
						position={[position.lat, position.lng]}
						icon={defaultIcon}
						alt={t('listingForm.point')}
					/>
				)}
				{position && <KeepInView {...position} />}
			</MapContainer>
		</div>
	);
};

export default MapPicker;
