/** The page translates these texts, so a change here needs a change in its `apiErrors.json`. */
export const DEMO_MESSAGES = {
	account: 'Demo accounts cannot be changed',
	users: 'The demo manager cannot change users',
	rows: 'The demo manager can only approve practice listings and change the status of practice bookings',
	payment: 'The demo manager cannot cancel payments of other people',
	seedListing: 'This listing belongs to the demo and cannot be changed',
	practiceListing: 'A practice listing can only be approved or rejected',
} as const;
