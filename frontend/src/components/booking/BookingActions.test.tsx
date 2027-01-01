import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import '../../i18n';
import { store } from '../../store/store';
import type { Booking, BookingStatus, PaymentStatus } from '../../types';
import BookingActions from './BookingActions';

it.each<[BookingStatus, PaymentStatus | undefined, string[]]>([
	['PENDING', undefined, ['Pay', 'Cancel the booking']],
	['PENDING', 'PENDING', ['Pay', 'Cancel the booking']],
	['PENDING', 'FAILED', ['Pay', 'Cancel the booking']],
	['PENDING', 'PAID', ['Cancel the booking']],
	['CONFIRMED', undefined, ['Pay', 'Cancel the booking']],
	['CONFIRMED', 'PAID', ['Cancel the booking']],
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
	const { container } = render(
		<Provider store={store}>
			<MemoryRouter>
				<BookingActions
					booking={booking as Booking}
					isSaving={false}
					onCancel={() => {}}
					onRepeatRefund={() => {}}
					onDelete={() => {}}
				/>
			</MemoryRouter>
		</Provider>,
	);
	const shown = [...container.querySelectorAll('a, button')].map(({ textContent }) => textContent);
	expect(shown).toEqual(buttons);
});
