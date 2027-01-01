import { render } from '@testing-library/react';
import L from 'leaflet';
import { expect, it, vi } from 'vitest';
import MapPicker from './MapPicker';

const { handlers } = vi.hoisted(() => ({
	handlers: { click: (_event: { latlng: L.LatLng }) => {} },
}));
vi.mock('react-leaflet', () => ({
	MapContainer: ({ children }: { children: React.ReactNode }) => children,
	ZoomControl: () => null,
	Marker: () => null,
	TileLayer: () => null,
	useMapEvents: (given: typeof handlers) => Object.assign(handlers, given),
}));

it('a click on the second copy of the world gives a longitude that exists', () => {
	const onSelect = vi.fn();
	render(<MapPicker onSelect={onSelect} />);

	handlers.click({ latlng: L.latLng(50, 390.5) });

	expect(onSelect).toHaveBeenCalledWith({ latitude: '50.000000', longitude: '30.500000' });
});
