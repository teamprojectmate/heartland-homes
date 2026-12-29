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

	it.each(['danger', 'info'])('keeps "%s" until the visitor closes it', (type) => {
		const onClose = vi.fn();
		render(<Notification message="The refund is not finished" type={type} onClose={onClose} />);

		act(() => vi.advanceTimersByTime(LONG_AFTER_MS));
		expect(screen.getByRole('alert')).toBeInTheDocument();
		expect(onClose).not.toHaveBeenCalled();

		fireEvent.click(screen.getByRole('button'));
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(onClose).toHaveBeenCalledOnce();
	});

	it.each(['success', 'warning'])('closes "%s" by itself', (type) => {
		render(<Notification message="Saved" type={type} />);

		act(() => vi.advanceTimersByTime(LONG_AFTER_MS));
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});
});
