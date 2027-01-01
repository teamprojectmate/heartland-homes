import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import i18n from '../i18n';
import BaseMap from './BaseMap';
import MapPicker from './MapPicker';

const LISTING = {
	id: 1,
	name: 'House',
	nameUk: 'Будинок',
	city: 'Kyiv',
	latitude: 50,
	longitude: 30,
};

beforeEach(() => i18n.changeLanguage('uk'));
afterEach(() => i18n.changeLanguage('en'));

it('the buttons and the pins of the map have names in the language of the page', async () => {
	render(<BaseMap items={[LISTING]} />);
	expect(screen.getByRole('button', { name: 'Наблизити' })).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Віддалити' })).toBeInTheDocument();
	fireEvent.click(screen.getByRole('button', { name: 'Будинок' }));
	expect(await screen.findByRole('button', { name: 'Закрити' })).toBeInTheDocument();

	await act(() => i18n.changeLanguage('en'));
	expect(screen.getAllByRole('button', { name: /^Zoom/ })).toHaveLength(2);
	expect(screen.getByRole('button', { name: 'House' })).toBeInTheDocument();
});

it('the point chosen in the form has a name too', async () => {
	render(<MapPicker position={{ lat: 50, lng: 30 }} onSelect={vi.fn()} />);
	expect(screen.getByRole('button', { name: 'Точка на карті' })).toBeInTheDocument();
	await act(() => i18n.changeLanguage('en'));
	expect(screen.getByRole('button', { name: 'Point on the map' })).toBeInTheDocument();
});
