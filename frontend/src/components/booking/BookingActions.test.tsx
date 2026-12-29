import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import '../../i18n';
import { store } from '../../store/store';
import type { Booking, BookingStatus, PaymentStatus } from '../../types';
import BookingActions from './BookingActions';

it.each<[BookingStatus, PaymentStatus | undefined, string[]]>([
	['PENDING', undefined, ['Pay', 'Cancel']],
	['PENDING', 'PENDING', ['Cancel']],
	['PENDING', 'PAID', []],
	['CONFIRMED', undefined, ['Cancel']],
	['CONFIRMED', 'PAID', []],
	['CANCELED', undefined, ['Delete']],
	['CANCELED', 'CANCELED', []],
	['CANCELED', 'PAID', []],
])('%s with the payment %s: the buttons are %j', (status, paymentStatus, buttons) => {
	const payment = paymentStatus && { status: paymentStatus };
	render(
		<Provider store={store}>
			<MemoryRouter>
				<BookingActions
					booking={{ id: 1, status, payment } as Booking}
					onCancel={() => {}}
					onDelete={() => {}}
				/>
			</MemoryRouter>
		</Provider>,
	);
	expect(screen.queryAllByRole('button').map((button) => button.textContent?.trim())).toEqual(
		buttons,
	);
});
