import { useCallback, useEffect, useState } from 'react';
import { fetchBookingById } from '../api/bookings/bookingsService';
import { isRefusal, MAX_WAIT_MS } from '../api/patientAdapter';
import { checkPayment } from '../api/payments/paymentService';
import type { Booking } from '../types';

export const ASK_TIMES = 5;
export const ASK_PAUSE_MS = 3000;

export type PaymentResult =
	| { kind: 'asking' | 'late' }
	| { kind: 'refused'; error: unknown }
	| { kind: 'known'; booking: Booking };

const askServer = async (bookingId: number): Promise<PaymentResult> => {
	try {
		const { status } = await checkPayment(bookingId);
		if (status === 'PENDING') return { kind: 'late' };
		// Whether the money stays or goes back depends on the booking
		return { kind: 'known', booking: await fetchBookingById(bookingId) };
	} catch (error: unknown) {
		return isRefusal(error) ? { kind: 'refused', error } : { kind: 'late' };
	}
};

/** Asks a few times, because the bank can answer later than the guest comes back from its page. */
export const usePaymentResult = (bookingId: number) => {
	const [result, setResult] = useState<PaymentResult>({ kind: 'asking' });
	const [round, setRound] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new round asks again
	useEffect(() => {
		if (!Number.isInteger(bookingId) || bookingId <= 0) {
			setResult({ kind: 'refused', error: null });
			return;
		}
		let isLeft = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const deadline = Date.now() + MAX_WAIT_MS;

		const ask = async (timesLeft: number) => {
			const answer = await askServer(bookingId);
			if (isLeft) return;
			if (answer.kind === 'late' && timesLeft > 1 && Date.now() < deadline) {
				timer = setTimeout(() => ask(timesLeft - 1), ASK_PAUSE_MS);
			} else setResult(answer);
		};
		setResult({ kind: 'asking' });
		ask(ASK_TIMES);

		return () => {
			isLeft = true;
			clearTimeout(timer);
		};
	}, [bookingId, round]);

	const askAgain = useCallback(() => setRound((last) => last + 1), []);
	return { result, askAgain };
};
