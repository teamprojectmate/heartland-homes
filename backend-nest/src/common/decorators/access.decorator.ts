import { SetMetadata } from '@nestjs/common';

export const ACCESS_KEY = 'access';
export type Access = 'public' | 'guest';

/** Opens a route to everybody and never looks at a token. Without a mark a route needs a sign-in. */
export const Public = () => SetMetadata(ACCESS_KEY, 'public' satisfies Access);

/**
 * For public routes that show more to a signed-in person. A bad token is still 401 and not a guest:
 * the page then renews it, and the owner does not lose their own listing.
 */
export const GuestAllowed = () => SetMetadata(ACCESS_KEY, 'guest' satisfies Access);
