import { readFileSync } from 'node:fs';
import { configureStore } from '@reduxjs/toolkit';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it } from 'vitest';
import i18n from '../i18n';
import AccommodationCard from '../pages/Accommodations/AccommodationCard';
import authReducer from '../store/slices/authSlice';
import type { Accommodation } from '../types';
import { getStatusLabel } from '../utils/statusLabels';
import { mapType, typeTranslations } from '../utils/translations';

const schema = readFileSync('../backend-nest/prisma/schema.prisma', 'utf8');
/** The values the API can send. */
const apiValues = (name: string) => {
	const values = schema
		.match(new RegExp(`enum ${name} \\{([^}]+)\\}`))?.[1]
		.trim()
		.split(/\s+/);
	if (!values) throw new Error(`No ${name} in the API schema`);
	return values;
};

const variables = readFileSync('src/styles/abstract/_variables.scss', 'utf8');
const toneList = variables.match(/\$status-tones: \(([^)]+)\)/)?.[1] ?? '';
const tones = Object.fromEntries(
	[...toneList.matchAll(/([\w-]+): ([\w-]+)/g)].map(([, status, tone]) => [status, tone]),
);

const show = (element: React.ReactElement) =>
	render(
		<Provider store={configureStore({ reducer: { auth: authReducer } })}>
			<MemoryRouter>{element}</MemoryRouter>
		</Provider>,
	);

beforeAll(async () => {
	await i18n.changeLanguage('en');
});

describe('listing type', () => {
	it.each(apiValues('AccommodationType'))('%s has its own icon and word', (type) => {
		const { label, icon } = mapType(type, i18n.t);
		expect(typeTranslations).toHaveProperty(type);
		expect(icon).not.toBe(mapType('', i18n.t).icon);
		expect(label).not.toContain('accommodationType.');
	});
});

describe('status', () => {
	it.each([
		['booking', 'BookingStatus'],
		['payment', 'PaymentStatus'],
		['accommodation', 'AccommodationStatus'],
	] as const)('every %s status has a tone and a word', (context, enumName) => {
		const statuses = apiValues(enumName);
		for (const status of statuses) {
			const { className, text } = getStatusLabel(status, i18n.t, context);
			expect(className, status).not.toBe('badge-status-unknown');
			expect(tones, status).toHaveProperty(className.replace('badge-status-', ''));
			expect(text, status).not.toMatch(/^status\.|^$/);
		}
	});

	it('an unknown one is neutral and keeps its word', () => {
		const { className, text } = getStatusLabel('SOMETHING', i18n.t);
		expect(tones[className.replace('badge-status-', '')]).toBe('neutral');
		expect(text).toBe('SOMETHING');
	});
});

describe('listing card', () => {
	const card = (bedrooms?: number | null, type = 'HOUSE') => {
		const listing = { id: 1, type, bedrooms, city: 'Kyiv', dailyRate: 100 };
		return show(<AccommodationCard accommodation={listing as unknown as Accommodation} />)
			.container;
	};

	it('has no colour of its own', () => {
		expect(card(2).querySelector('[style]')).toBeNull();
	});

	it.each([0, null, undefined])('shows no badge for %s bedrooms', (bedrooms) => {
		expect(card(bedrooms).querySelectorAll('.badge')).toHaveLength(1);
	});

	it('shows bedrooms, and a type it does not know', () => {
		const badges = card(2, 'CASTLE').querySelectorAll('.badge');
		expect(badges).toHaveLength(2);
		expect(badges[0]).toHaveTextContent('CASTLE');
		expect(badges[1]).toHaveTextContent('2');
	});
});
