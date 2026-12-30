/** `FRONTEND_URL` as a list: the first address is the site, the others may also ask the API. */
export const siteAddresses = (list: string): string[] => list.split(',').map((url) => url.trim());

/** Written as a browser sends it in `Origin`, or the answers would be blocked without a word. */
const isAddress = (url: string): boolean =>
	/^https?:/.test(url) && URL.canParse(url) && new URL(url).origin === url;

export const areSiteAddresses = (list: unknown): boolean =>
	typeof list === 'string' && siteAddresses(list).every(isAddress);
