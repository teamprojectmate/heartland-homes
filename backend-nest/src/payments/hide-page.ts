import type { Payment } from '@prisma/client';

/**
 * The address of a Stripe page opens it to anybody, with what the guest gave it, and the address
 * can be made from the id of the page. So only the guest gets them.
 */
export const hidePage = <T extends Pick<Payment, 'sessionUrl' | 'stripeSessionId'>>(
	payment: T,
	isOwner: boolean,
): T => (isOwner ? payment : { ...payment, sessionUrl: null, stripeSessionId: null });
