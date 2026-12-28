import '../i18n';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it } from 'vitest';
import { createPayment } from '../store/slices/paymentsSlice';
import { store } from '../store/store';
import PageWrapper from './PageWrapper';

it.each([
	['another address of the same page', '/page/2'],
	['a page without the wrapper, like the admin pages', '/admin'],
])('an error does not follow the visitor to %s', async (_, address) => {
	render(
		<Provider store={store}>
			<MemoryRouter initialEntries={['/page/1']}>
				<Link to={address}>next</Link>
				<Routes>
					<Route path="/page/:id" element={<PageWrapper>page</PageWrapper>} />
					<Route path="/admin" element="admin" />
				</Routes>
			</MemoryRouter>
		</Provider>,
	);
	act(() => {
		store.dispatch({ type: createPayment.rejected.type, payload: 'Failed to create payment' });
	});
	expect(screen.getByRole('alert')).toBeInTheDocument();

	await userEvent.click(screen.getByRole('link'));

	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	expect(store.getState().payments.error).toBeNull();
});
