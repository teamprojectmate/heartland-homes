import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { BlockList, isIP } from 'node:net';

/** Both are set by the middleware of the site: `frontend/src/edge/visitorHeaders.ts`. */
export const PROXY_SECRET_HEADER = 'x-heartland-proxy-secret';
export const VISITOR_ADDRESS_HEADER = 'x-heartland-visitor-address';
/** Set by Cloudflare, which stands in front of Render and refuses requests that bring their own. */
const CLOUDFLARE_ADDRESS_HEADER = 'cf-connecting-ip';

type Header = string | string[] | undefined;

const INNER_NETWORKS = new BlockList();
for (const [network, prefix] of [
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.168.0.0', 16],
] as const) {
	INNER_NETWORKS.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
	['::', 127],
	['fc00::', 7],
	['fe80::', 10],
] as const) {
	INNER_NETWORKS.addSubnet(network, prefix, 'ipv6');
}

/** One address of a visitor, not a list and not an inner address of the hosting. */
function publicAddress(header: Header): string | undefined {
	if (typeof header !== 'string') return undefined;
	const version = isIP(header);
	if (version === 0) return undefined;
	return INNER_NETWORKS.check(header, version === 6 ? 'ipv6' : 'ipv4') ? undefined : header;
}

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Digests have one length, so the time of the comparison tells nothing about the secret. */
function isFromSite(header: Header, secret: string | undefined): boolean {
	if (typeof header !== 'string' || !secret) return false;
	return timingSafeEqual(digest(header), digest(secret));
}

/**
 * Whose request it is, or `undefined` when nobody trusted has named the address.
 *
 * Visitors of the site come through a few addresses of Vercel, so the site names the visitor
 * itself. `X-Forwarded-For` is not read: Vercel sometimes passes on what the visitor wrote there.
 */
export function visitorAddress(
	headers: IncomingHttpHeaders,
	secret: string | undefined,
): string | undefined {
	const fromSite = isFromSite(headers[PROXY_SECRET_HEADER], secret)
		? publicAddress(headers[VISITOR_ADDRESS_HEADER])
		: undefined;
	return fromSite ?? publicAddress(headers[CLOUDFLARE_ADDRESS_HEADER]);
}
