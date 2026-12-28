import type React from 'react';
import { useCallback, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { clearAccommodationsError } from '../store/slices/accommodationsSlice';
import { clearBookingsError } from '../store/slices/bookingsSlice';
import { clearPaymentsError } from '../store/slices/paymentsSlice';
import { clearUserError } from '../store/slices/userSlice';
import Notification from './Notification';

type PageWrapperProps = {
	title?: string;
	children: React.ReactNode;
	extraErrors?: string[];
};

const PageWrapper = ({ title, children, extraErrors = [] }: PageWrapperProps) => {
	const dispatch = useAppDispatch();
	const location = useLocation();

	const userError = useAppSelector((s) => s.user.error);
	const bookingsError = useAppSelector((s) => s.bookings.error);
	const accommodationsError = useAppSelector((s) => s.accommodations.error);
	const paymentsError = useAppSelector((s) => s.payments.error);

	const errors = [
		userError,
		bookingsError,
		accommodationsError,
		paymentsError,
		...extraErrors,
	].filter(Boolean);

	const clearAllErrors = useCallback(() => {
		dispatch(clearUserError());
		dispatch(clearBookingsError());
		dispatch(clearAccommodationsError());
		dispatch(clearPaymentsError());
	}, [dispatch]);

	// An error belongs to the page where it happened
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new address is the reason to clear
	useEffect(() => {
		clearAllErrors();
		return clearAllErrors;
	}, [clearAllErrors, location.pathname]);

	useEffect(() => {
		document.title = title ? `${title} | Heartland Homes` : 'Heartland Homes';
	}, [title]);

	return (
		<>
			{errors.map((err) => (
				<Notification
					key={String(err)}
					message={String(err)}
					type="danger"
					onClose={clearAllErrors}
				/>
			))}
			{children}
		</>
	);
};

export default PageWrapper;
