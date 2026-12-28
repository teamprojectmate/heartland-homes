import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NO_IMAGE } from '../utils/getSafeImageUrl';
import AccommodationImage from './AccommodationImage';

const BROKEN = 'https://example.com/broken.jpg';
const image = () => screen.getByRole('img');

describe('AccommodationImage', () => {
	it('shows the placeholder instead of a broken picture and does not load it again', () => {
		render(<AccommodationImage src={BROKEN} alt="House" />);
		expect(image()).toHaveAttribute('src', BROKEN);

		fireEvent.error(image());
		expect(image()).toHaveAttribute('src', NO_IMAGE);

		const changes = new MutationObserver(() => {});
		changes.observe(image(), { attributes: true });
		fireEvent.error(image());
		fireEvent.error(image());
		expect(changes.takeRecords()).toEqual([]);
		expect(image()).toHaveAttribute('src', NO_IMAGE);
	});

	it('shows the next picture after a broken one', () => {
		const { rerender } = render(<AccommodationImage src={BROKEN} alt="House" />);
		fireEvent.error(image());

		rerender(<AccommodationImage src="https://example.com/good.jpg" alt="House" />);
		expect(image()).toHaveAttribute('src', 'https://example.com/good.jpg');
	});
});
