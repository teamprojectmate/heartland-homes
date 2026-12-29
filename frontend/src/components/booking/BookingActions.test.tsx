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
	['PENDING', 'PENDING', ['Pay', 'Cancel']],
	['PENDING', 'FAILED', ['Pay', 'Cancel']],
	['PENDING', 'PAID', ['Cancel']],
	['CONFIRMED', undefined, ['Pay', 'Cancel']],
	['CONFIRMED', 'PAID', ['Cancel']],
	['COMPLETED', 'PAID', []],
	['CANCELED', undefined, ['Delete']],
	['CANCELED', 'CANCELED', []],
	['CANCELED', 'PAID', ['Repeat the refund']],
	['CANCELED', 'REFUNDED', []],
])('%s with the payment %s: the buttons are %j', (status, paymentStatus, buttons) => {
	const payment = paymentStatus && { status: paymentStatus };
	const booking = {
		id: 1,
		status,
		payment,
		createdAt: new Date().toISOString(),
		checkInDate: '2099-06-01',
		checkOutDate: '2099-06-05',
	};
	render(
		<Provider store={store}>
			<MemoryRouter>
				<BookingActions
					booking={booking as Booking}
					onCancel={() => {}}
					onRepeatRefund={() => {}}
					onDelete={() => {}}
				/>
			</MemoryRouter>
		</Provider>,
	);
	expect(screen.queryAllByRole('button').map((button) => button.textContent?.trim())).toEqual(
		buttons,
	);
});
