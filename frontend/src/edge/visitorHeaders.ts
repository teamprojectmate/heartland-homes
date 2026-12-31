/** The API reads both: `backend-nest/src/limits/visitor-address.ts`. A test compares the names. */
export const PROXY_SECRET_HEADER = 'x-heartland-proxy-secret';
export const VISITOR_ADDRESS_HEADER = 'x-heartland-visitor-address';

/** What a visitor can write about their address. */
const FORGEABLE_HEADERS = [
	PROXY_SECRET_HEADER,
	VISITOR_ADDRESS_HEADER,
	'x-forwarded-for',
	'x-vercel-forwarded-for',
	'x-real-ip',
];

/** What `openssl rand -hex 32` prints. A value pasted with a line break would break the request. */
const SECRET_FORMAT = /^[0-9a-f]{64}$/;

/**
 * Headers of a request to the API: those of the visitor, plus the address of the visitor and the
 * secret that proves who has named it. Both or neither: without them the API still answers, but
 * counts all visitors behind one address of Vercel together.
 */
export function withVisitor(
	incoming: Headers,
	secret: string | undefined,
	address: string | undefined,
): Headers {
	const headers = new Headers(incoming);
	for (const name of FORGEABLE_HEADERS) headers.delete(name);

	if (address && secret && SECRET_FORMAT.test(secret)) {
		headers.set(PROXY_SECRET_HEADER, secret);
		headers.set(VISITOR_ADDRESS_HEADER, address);
	}
	return headers;
}
