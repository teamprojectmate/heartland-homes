import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import vercel from '../../vercel.json';

const SITE = 'https://heartland-homes.vercel.app';
const ICONS_LIMIT_BYTES = 20 * 1024;

const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
const iconPaths = [...page.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map(
	(link) => link.getAttribute('href'),
);
const meta = (property: string) =>
	page.querySelector(`meta[property="${property}"]`)?.getAttribute('content') ?? '';

describe('icons and the link preview', () => {
	it('links only icons that exist and stay small', () => {
		expect(iconPaths).toHaveLength(3);
		const total = iconPaths.reduce((sum, path) => sum + statSync(`public${path}`).size, 0);
		expect(total).toBeLessThan(ICONS_LIMIT_BYTES);
	});

	it('answers /favicon.ico with an existing icon', () => {
		const rule = vercel.rewrites.find(({ source }) => source === '/favicon.ico');
		expect(iconPaths).toContain(rule?.destination);
	});

	it('paints the bar of a phone browser in the main colour', () => {
		const theme = readFileSync('src/styles/abstract/_theme.scss', 'utf8');
		const mainColour = theme.match(/--color-primary: (#\w+)/)?.[1];
		const bar = page.querySelector('meta[name="theme-color"]')?.getAttribute('content');
		expect(bar).toBe(mainColour);
	});

	// Messengers ignore a relative address.
	it('gives messengers a title, a text and a picture with the full address', () => {
		expect(meta('og:title')).not.toBe('');
		expect(meta('og:description')).not.toBe('');
		const image = meta('og:image');
		expect(image.startsWith(`${SITE}/`)).toBe(true);
		expect(statSync(`public${image.slice(SITE.length)}`).isFile()).toBe(true);
	});

	it('does not send a shared listing to the home page', () => {
		expect(page.querySelector('meta[property="og:url"], link[rel="canonical"]')).toBeNull();
	});
});
