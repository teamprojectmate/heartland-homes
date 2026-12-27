import '../i18n';
import { render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authService from '../api/auth/authService';
import { store } from '../store/store';
import AppRoutes from './AppRoutes';

vi.mock('../api/auth/authService', () => ({ default: { getProfile: vi.fn() } }));

const openPage = (url: string) =>
	render(
		<Provider store={store}>
			<MemoryRouter initialEntries={[url]}>
				<Suspense fallback={null}>
					<AppRoutes />
				</Suspense>
			</MemoryRouter>
		</Provider>,
	);

describe('AppRoutes', () => {
	beforeEach(() => {
		sessionStorage.clear();
		vi.mocked(authService.getProfile).mockReset();
	});

	it.each(['/login', '/register'])('%s offers only the email and password form', (url) => {
		const { container } = openPage(url);

		expect(container.querySelector('input[type="password"]')).toBeInTheDocument();
		expect(screen.getAllByRole('button')).toHaveLength(1);
		expect(container).not.toHaveTextContent(/google/i);
	});

	// A token from the address would sign the visitor into someone else's account
	it.each(['/login/success', '/auth/success'])('%s ignores a token in the address', async (url) => {
		openPage(`${url}?token=stolen`);

		expect(await screen.findByText('404')).toBeInTheDocument();
		expect(sessionStorage.getItem('auth')).toBeNull();
		expect(authService.getProfile).not.toHaveBeenCalled();
	});
});
