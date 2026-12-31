import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getBookedDates } from '../../api/accommodations/accommodationService';
import bookingsService from '../../api/bookings/bookingsService';
import authReducer from '../../store/slices/authSlice';
import bookingsReducer from '../../store/slices/bookingsSlice';
import type { Accommodation } from '../../types';
import BookingForm from './BookingForm';

vi.mock(import('react-i18next'), async (importOriginal) => ({
	...(await importOriginal()),
	useTranslation: (() => ({
		// mirror i18next: a missing key falls back to defaultValue when one is given
		t: (key: string, options?: { defaultValue?: string; dates?: string }) =>
			options?.defaultValue ?? [key, options?.dates].filter(Boolean).join(' '),
		i18n: { language: 'en' },
	})) as never,
}));

const navigate = vi.fn();
vi.mock(import('react-router-dom'), async (importOriginal) => ({
	...(await importOriginal()),
	useNavigate: () => navigate,
}));

vi.mock('../../api/accommodations/accommodationService', () => ({
	getBookedDates: vi.fn(),
}));

vi.mock('../../api/bookings/bookingsService', () => ({
	default: { createBooking: vi.fn() },
}));

const accommodation = { id: 7, dailyRate: 100 } as Accommodation;

const onStayChange = vi.fn();
/** To see that a message does not close by itself. */
const TIMERS = ['Date', 'setTimeout', 'clearTimeout'] as const;

const renderForm = (
	listing = accommodation,
	address = '/',
	session: 'signedIn' | 'guest' = 'signedIn',
) => {
	const store = configureStore({
		reducer: { auth: authReducer, bookings: bookingsReducer },
		preloadedState: { auth: { ...authReducer(undefined, { type: 'init' }), session } },
	});
	const view = render(
		<Provider store={store}>
			<MemoryRouter initialEntries={[address]}>
				<BookingForm accommodation={listing} onStayChange={onStayChange} signInState={null} />
			</MemoryRouter>
		</Provider>,
	);
	return { ...view, store };
};

/** The form when the answer about the booked days is already here. */
const openForm = async () => {
	renderForm();
	await act(async () => {});
};

const checkIn = () => screen.getByLabelText<HTMLInputElement>('booking.checkInDate');
const checkOut = () => screen.getByLabelText<HTMLInputElement>('booking.checkOutDate');

/** Enters a day and leaves the field: a day that is not allowed goes away. The calendar stays closed. */
const pick = (field: HTMLInputElement, day: string) => {
	fireEvent.change(field, { target: { value: day } });
	fireEvent.blur(field);
};

const pickDates = () => {
	pick(checkIn(), '06 Oct 2030');
	pick(checkOut(), '09 Oct 2030');
};

const book = async () => {
	pickDates();
	await userEvent.click(screen.getByRole('button', { name: 'booking.bookNow' }));
};

describe('BookingForm', () => {
	const originalTz = process.env.TZ;

	beforeAll(() => {
		process.env.TZ = 'Europe/Kyiv';
	});

	afterAll(() => {
		process.env.TZ = originalTz;
	});

	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-09-01T09:00:00Z') });
		Element.prototype.scrollIntoView = vi.fn(); // jsdom does not scroll
	});

	afterEach(() => {
		vi.useRealTimers();
		process.env.TZ = 'Europe/Kyiv';
	});

	it('warns that booked dates cannot be loaded, until the visitor closes it', async () => {
		vi.useFakeTimers({ toFake: [...TIMERS], now: new Date('2030-09-01T09:00:00Z') });
		vi.mocked(getBookedDates).mockRejectedValue(new Error('network'));

		await openForm();
		await act(() => vi.advanceTimersByTimeAsync(10_000));

		expect(screen.getByText('booking.bookedDatesError')).toBeInTheDocument();
	});

	it('shows the price of the whole stay', async () => {
		vi.mocked(getBookedDates).mockResolvedValue([]);

		renderForm({ ...accommodation, dailyRate: 1500 });
		pickDates();

		expect(await screen.findByText('4 500 UAH')).toBeInTheDocument();
	});

	it('sends the selected calendar days without a time zone shift', async () => {
		vi.mocked(getBookedDates).mockResolvedValue([]);
		vi.mocked(bookingsService.createBooking).mockResolvedValue({ id: 1 } as never);

		renderForm();
		await book();

		await waitFor(() =>
			expect(bookingsService.createBooking).toHaveBeenCalledWith({
				accommodationId: 7,
				checkInDate: '2030-10-06',
				checkOutDate: '2030-10-09',
			}),
		);
		await waitFor(() => expect(navigate).toHaveBeenCalledWith('/my-bookings'));
		// "Back" must not find these dates in the address: they are taken now, by the guest
		expect(onStayChange).toHaveBeenLastCalledWith({ checkIn: '', checkOut: '', guests: '1' });
		expect(onStayChange.mock.invocationCallOrder.at(-1)).toBeLessThan(
			navigate.mock.invocationCallOrder[0] as number,
		);
	});

	describe('guests', () => {
		const guests = () => screen.getByLabelText<HTMLSelectElement>(/^booking\.guests/);
		const sent = () => vi.mocked(bookingsService.createBooking).mock.calls[0]?.[0];

		beforeEach(() => {
			vi.mocked(getBookedDates).mockResolvedValue([]);
			vi.mocked(bookingsService.createBooking).mockResolvedValue({ id: 1 } as never);
		});

		it('are asked from 1 to what the listing takes, and sent as a number', async () => {
			renderForm({ ...accommodation, maxGuests: 4 });
			expect(guests()).toHaveValue('1');
			expect(screen.getByText('booking.guestsUpTo')).toBeInTheDocument();
			expect([...guests().options].map(({ value }) => value)).toEqual(['1', '2', '3', '4']);

			await userEvent.selectOptions(guests(), '3');
			await book();

			await waitFor(() => expect(sent()).toMatchObject({ guests: 3 }));
		});

		it('are up to 50 when the listing has no number, and no maximum is promised', async () => {
			renderForm({ ...accommodation, maxGuests: null });
			expect(guests().options).toHaveLength(50);
			expect(screen.getByText('booking.guests')).toBeInTheDocument();

			await userEvent.selectOptions(guests(), '50');
			await book();
			await waitFor(() => expect(sent()).toMatchObject({ guests: 50 }));
		});

		it.each([
			['3', '3'],
			['9', '4'],
			['abc', '1'],
		])('start with the number from the address: %s is %s', async (inAddress, expected) => {
			renderForm({ ...accommodation, maxGuests: 4 }, `/?guests=${inAddress}`);
			expect(guests()).toHaveValue(expected);
			await book();
			await waitFor(() => expect(sent()).toMatchObject({ guests: Number(expected) }));
		});

		it('are neither asked nor sent while the API does not know them', async () => {
			renderForm(accommodation, '/?guests=3');
			expect(screen.queryByLabelText(/^booking\.guests/)).not.toBeInTheDocument();
			await book();
			await waitFor(() => expect(sent()).toBeDefined());
			expect(sent()).not.toHaveProperty('guests');
		});
	});

	it.each([
		['on the day of the check-out', '09 Oct 2030', ''],
		['after the check-out', '12 Oct 2030', ''],
		['with the night of another guest between', '03 Oct 2030', ''],
		['more than 60 nights before', '05 Aug 2030', ''],
		['still possible', '07 Oct 2030', '09 Oct 2030'],
	])('a new check-in, %s (%s): the check-out is then "%s"', async (_, newCheckIn, expected) => {
		vi.setSystemTime(new Date('2030-08-01T09:00:00Z'));
		vi.mocked(getBookedDates).mockResolvedValue(
			newCheckIn.includes('Aug') ? [] : [{ checkInDate: '2030-10-04', checkOutDate: '2030-10-06' }],
		);
		await openForm();
		pickDates();
		expect(checkOut()).toHaveValue('09 Oct 2030');

		pick(checkIn(), newCheckIn);

		expect(checkIn()).toHaveValue(newCheckIn);
		expect(checkOut()).toHaveValue(expected);
	});

	describe('dates from the address', () => {
		const ADDRESS = '/?checkIn=2030-10-06&checkOut=2030-10-09&guests=2';
		const openWith = async (address: string, taken: [string, string][]) => {
			vi.mocked(getBookedDates).mockResolvedValue(
				taken.map(([checkInDate, checkOutDate]) => ({ checkInDate, checkOutDate })),
			);
			renderForm({ ...accommodation, maxGuests: 4 }, address);
			await act(async () => {});
		};

		it('fill the form, and nothing is reported until something changes', async () => {
			await openWith(ADDRESS, []);
			expect(checkIn()).toHaveValue('06 Oct 2030');
			expect(checkOut()).toHaveValue('09 Oct 2030');
			expect(screen.getByText('300 UAH')).toBeInTheDocument();
			expect(onStayChange).not.toHaveBeenCalled();

			await userEvent.selectOptions(screen.getByLabelText(/^booking\.guests/), '3');
			expect(onStayChange).toHaveBeenLastCalledWith({
				checkIn: '2030-10-06',
				checkOut: '2030-10-09',
				guests: '3',
			});
		});

		it.each<[string, string, string]>([
			['the first night', '2030-10-05', '2030-10-07'],
			['the last night', '2030-10-08', '2030-10-12'],
			['a night between', '2030-10-07', '2030-10-08'],
			['all of them', '2030-10-01', '2030-10-20'],
		])('taken by somebody (%s) go away, and the form says so', async (_, from, to) => {
			vi.useFakeTimers({ toFake: [...TIMERS], now: new Date('2030-09-01T09:00:00Z') });
			await openWith(ADDRESS, [[from, to]]);
			expect(checkIn()).toHaveValue('');
			expect(checkOut()).toHaveValue('');
			expect(screen.getByText('booking.datesTaken 06 Oct 2030 – 09 Oct 2030')).toBeInTheDocument();
			expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
			await act(() => vi.advanceTimersByTimeAsync(10_000));
			expect(screen.getByText(/^booking.datesTaken/)).toBeInTheDocument();
			expect(onStayChange).toHaveBeenLastCalledWith({ checkIn: '', checkOut: '', guests: '2' });

			pick(checkIn(), '25 Oct 2030');
			expect(screen.queryByText(/^booking.datesTaken/)).not.toBeInTheDocument();
		});

		it('stay when other guests leave and come on the same days', async () => {
			await openWith(ADDRESS, [
				['2030-10-01', '2030-10-06'],
				['2030-10-09', '2030-10-12'],
			]);
			expect(checkIn()).toHaveValue('06 Oct 2030');
			expect(checkOut()).toHaveValue('09 Oct 2030');
			expect(screen.queryByText(/^booking.datesTaken/)).not.toBeInTheDocument();
		});

		it('are not filled in when they cannot be booked', async () => {
			await openWith('/?checkIn=2030-08-30&checkOut=2030-09-04', []);
			expect(checkIn()).toHaveValue('');
			expect(checkOut()).toHaveValue('');
		});
	});

	it('a check-out alone is not taken by an earlier guest', async () => {
		let answer = (_: { checkInDate: string; checkOutDate: string }[]) => {};
		vi.mocked(getBookedDates).mockReturnValue(
			new Promise((resolve) => {
				answer = resolve;
			}),
		);
		renderForm();
		pick(checkOut(), '09 Oct 2030');
		await act(async () => answer([{ checkInDate: '2030-09-10', checkOutDate: '2030-09-12' }]));

		expect(checkOut()).toHaveValue('09 Oct 2030');
		expect(screen.queryByText(/^booking.datesTaken/)).not.toBeInTheDocument();
	});

	it('a visitor without a sign-in gets a link in place of the button', async () => {
		vi.mocked(getBookedDates).mockResolvedValue([]);
		renderForm(accommodation, '/', 'guest');
		await act(async () => {});
		expect(screen.getByRole('link', { name: 'booking.signInToBook' })).toHaveAttribute(
			'href',
			'/login',
		);
		expect(screen.queryByRole('button', { name: 'booking.bookNow' })).not.toBeInTheDocument();
	});

	it('takes 60 nights and not 61', async () => {
		vi.mocked(getBookedDates).mockResolvedValue([]);
		await openForm();
		pick(checkIn(), '01 Oct 2030');

		pick(checkOut(), '01 Dec 2030');
		expect(checkOut()).toHaveValue('');
		pick(checkOut(), '30 Nov 2030');
		expect(checkOut()).toHaveValue('30 Nov 2030');
	});

	it('lets check-out fall on the day of the next guest, and not past it', async () => {
		vi.mocked(getBookedDates).mockResolvedValue([
			{ checkInDate: '2030-10-10', checkOutDate: '2030-10-12' },
		]);
		await openForm();
		pick(checkIn(), '06 Oct 2030');

		pick(checkOut(), '11 Oct 2030');
		expect(checkOut()).toHaveValue('');
		pick(checkOut(), '10 Oct 2030');
		expect(checkOut()).toHaveValue('10 Oct 2030');
	});

	// The server counts from the day in Kyiv, and there it is 11 March 2027 in both rows
	it.each([
		['America/New_York', 'still yesterday', 10, '2027-03-10T22:30:00Z'],
		['Asia/Tokyo', 'already tomorrow', 12, '2027-03-11T20:00:00Z'],
	])('counts the days of check-in in Kyiv: in %s it is %s', async (zone, _, localDay, now) => {
		process.env.TZ = zone;
		vi.setSystemTime(new Date(now));
		expect(new Date().getDate()).toBe(localDay);
		vi.mocked(getBookedDates).mockResolvedValue([]);
		await openForm();

		pick(checkIn(), '10 Mar 2027');
		expect(checkIn()).toHaveValue('');
		pick(checkIn(), '11 Mar 2027');
		expect(checkIn()).toHaveValue('11 Mar 2027');
		pick(checkIn(), '11 Mar 2028');
		expect(checkIn()).toHaveValue('11 Mar 2027');
		pick(checkIn(), '10 Mar 2028');
		expect(checkIn()).toHaveValue('10 Mar 2028');
	});

	describe('when the server does not answer a booking', () => {
		const MAY_BE_DONE = 'No answer, the booking may exist';
		let failBooking: (err: unknown) => void;

		beforeEach(() => {
			vi.mocked(getBookedDates).mockResolvedValue([]);
			vi.mocked(bookingsService.createBooking).mockReturnValue(
				new Promise((_, reject) => {
					failBooking = reject;
				}),
			);
		});

		it('warns in the form that the booking may exist, and not a second time on the page', async () => {
			const { store } = renderForm();
			await book();
			failBooking(new AxiosError('timeout', 'ECONNABORTED'));

			expect(await screen.findByText(MAY_BE_DONE)).toBeInTheDocument();
			expect(store.getState().bookings.error).toBeNull();
		});

		it('does not pull a visitor who has moved on to "My bookings"', async () => {
			let finishBooking = (_: unknown) => {};
			vi.mocked(bookingsService.createBooking).mockReturnValue(
				new Promise((resolve) => {
					finishBooking = resolve as typeof finishBooking;
				}),
			);
			const { store, unmount } = renderForm();
			await book();
			unmount();
			finishBooking({ id: 1 });

			await waitFor(() => expect(store.getState().bookings.createStatus).toBe('succeeded'));
			expect(navigate).not.toHaveBeenCalled();
		});

		it('leaves the warning to the page when the form is already closed', async () => {
			const { store, unmount } = renderForm();
			await book();
			unmount();
			failBooking(new AxiosError('timeout', 'ECONNABORTED'));

			await waitFor(() => expect(store.getState().bookings.error).toBe(MAY_BE_DONE));
		});
	});
});
