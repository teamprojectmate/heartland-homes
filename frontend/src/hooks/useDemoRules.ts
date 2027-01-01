import { useMemo } from 'react';
import { useAppSelector } from '../store/hooks';
import type { Accommodation, Booking, User } from '../types';

type Listing = Pick<Accommodation, 'demoKind'>;

/** Which buttons to show. The API has the same rules (`demo.service.ts`) and refuses by itself. */
export const useDemoRules = () => {
	const isDemo = useAppSelector((state) => Boolean(state.auth.user?.isDemo));
	const isManager = useAppSelector((state) => state.auth.user?.cleanRole === 'MANAGER');

	return useMemo(() => {
		const isDemoManager = isDemo && isManager;

		return {
			isDemo,
			isManager,
			isDemoManager,
			canChangeListing: (listing: Listing) => !listing.demoKind && !isDemoManager,
			canSetListingStatus: (listing: Listing) =>
				isManager && (listing.demoKind === 'PRACTICE' || (!listing.demoKind && !isDemoManager)),
			canSetBookingStatus: (booking: Pick<Booking, 'isPractice'>) =>
				Boolean(booking.isPractice) || !isDemoManager,
			canManageUser: (user: Pick<User, 'isDemo'>) => !user.isDemo && !isDemoManager,
		};
	}, [isDemo, isManager]);
};
