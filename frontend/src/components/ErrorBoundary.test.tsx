import '../i18n';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ErrorBoundary from './ErrorBoundary';

const reload = vi.fn();
const realLocation = window.location;

beforeEach(() => {
	// React writes the caught error to the console
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.stubGlobal('location', { ...realLocation, reload });
});
afterEach(() => {
	vi.stubGlobal('location', realLocation);
	vi.restoreAllMocks();
	reload.mockClear();
});

const Broken = (): never => {
	throw new Error('Failed to fetch dynamically imported module');
};
const Site = () => (
	<>
		<Link to="/whole">whole</Link>
		<Link to="/broken">broken</Link>
		<ErrorBoundary>
			<Routes>
				<Route path="/broken" element={<Broken />} />
				<Route path="/whole" element={<p>the page</p>} />
			</Routes>
		</ErrorBoundary>
	</>
);
const open = (address: string) =>
	render(
		<MemoryRouter initialEntries={[address]}>
			<Site />
		</MemoryRouter>,
	);
const message = () => screen.queryByText(/Something went wrong/);
const goTo = (name: string) => userEvent.click(screen.getByRole('link', { name }));

it('«Try again» reloads the page: a file that did not load is asked for again', async () => {
	open('/broken');
	expect(message()).toBeVisible();
	await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
	expect(reload).toHaveBeenCalledTimes(1);
});

it('another address clears the error', async () => {
	open('/broken');
	await goTo('whole');
	expect(screen.getByText('the page')).toBeVisible();
	expect(message()).not.toBeInTheDocument();
});

it('a page that breaks while it opens shows the error, also after another broken one', async () => {
	open('/whole');
	await goTo('broken');
	expect(message()).toBeVisible();
	await goTo('broken');
	expect(message()).toBeVisible();
});
