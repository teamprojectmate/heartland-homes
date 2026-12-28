import '../i18n';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SLOW_REQUEST_MS, trackRequest, trackWaitForInternet } from '../api/connectionStatus';
import ConnectionStatus from './ConnectionStatus';

describe('ConnectionStatus', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('explains a slow request and disappears with the answer', () => {
		render(<ConnectionStatus />);
		const finish = trackRequest();

		expect(screen.getByRole('status')).toBeEmptyDOMElement();
		act(() => vi.advanceTimersByTime(SLOW_REQUEST_MS));
		expect(screen.getByRole('status')).toHaveTextContent('The demo server is waking up');

		act(finish);
		expect(screen.getByRole('status')).toBeEmptyDOMElement();
	});

	it('speaks about the connection of the visitor, not about the server', () => {
		render(<ConnectionStatus />);
		let stop = () => {};

		act(() => {
			stop = trackWaitForInternet();
		});
		expect(screen.getByRole('status')).toHaveTextContent('No internet connection');

		act(stop);
		expect(screen.getByRole('status')).toBeEmptyDOMElement();
	});
});
