import '../i18n';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Notification from './Notification';

const LONG_AFTER_MS = 60_000;

describe('Notification', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('keeps an error until the visitor closes it', () => {
		const onClose = vi.fn();
		render(
			<Notification message="Failed to delete accommodation" type="danger" onClose={onClose} />,
		);

		act(() => vi.advanceTimersByTime(LONG_AFTER_MS));
		expect(screen.getByRole('alert')).toBeInTheDocument();
		expect(onClose).not.toHaveBeenCalled();

		fireEvent.click(screen.getByRole('button'));
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(onClose).toHaveBeenCalledOnce();
	});

	it('closes good news by itself', () => {
		render(<Notification message="Saved" />);

		act(() => vi.advanceTimersByTime(LONG_AFTER_MS));
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});
});
