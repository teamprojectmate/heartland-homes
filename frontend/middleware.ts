import { isIP } from 'node:net';
// Not from the root of the package: that loads all of it before the first request
import { ipAddress } from '@vercel/functions/headers';
import { next } from '@vercel/functions/middleware';
// Vercel checks the types of this file by the rules of Node, which need the extension
import { withVisitor } from './src/edge/visitorHeaders.js';

/** Runs on Vercel before each request to the API and tells it who the visitor is. */
export const config = {
	runtime: 'nodejs',
	// The same as in `vercel.json`: `/api/:path*` would let `/api/` and `/api//users` pass by
	matcher: '/api/(.*)',
};

export default function middleware(request: Request): Response {
	const address = ipAddress(request);
	const headers = withVisitor(
		request.headers,
		process.env.VISITOR_PROXY_SECRET,
		address && isIP(address) ? address : undefined,
	);
	return next({ request: { headers } });
}
