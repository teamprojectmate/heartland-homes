export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/** Older versions signed other tokens with the same secret, and those must not open anything. */
export const ACCESS_TOKEN_TYPE = 'access';

export interface AccessTokenPayload {
	/** The user. */
	sub: number;
	/** The session, so that the token ends together with it. */
	sid: number;
	tokenType: typeof ACCESS_TOKEN_TYPE;
}
