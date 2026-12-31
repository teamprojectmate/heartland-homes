import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import vercel from '../../vercel.json';
import '../validation/schemas';

const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
const nginx = readFileSync('nginx.conf', 'utf8');
const [{ source, headers }] = vercel.headers;

/** Where Vercel sends a path: the first rule that matches. */
const destinationOf = (path: string) => {
	for (const rule of vercel.rewrites) {
		const match = path.match(new RegExp(`^${rule.source}$`));
		if (match) return rule.destination.replace('$1', match[1]);
	}
	return undefined;
};

describe('/api on the address of the site', () => {
	it.each([
		['/api/auth/login', 'https://heartland-homes-api.onrender.com/auth/login'],
		// An address with a dot is not a page for the last rule
		['/api/users/a.b', 'https://heartland-homes-api.onrender.com/users/a.b'],
		['/accommodations/1', '/index.html'],
		['/apiary', '/index.html'],
		['/assets/gone.js', undefined],
	])('Vercel: %s', (path, destination) => {
		expect(destinationOf(path)).toBe(destination);
	});

	it('nginx: the API gets the path without /api and the real address of the visitor', () => {
		const rules = nginx.match(/location \/api\/ \{([^}]*)\}/)?.[1];
		// The slash at the end removes /api
		expect(rules).toContain('proxy_pass http://backend:3000/;');
		expect(rules).toContain('proxy_set_header X-Forwarded-For $remote_addr;');
		// The API believes this one, and here a visitor could write it
		expect(rules).toContain('proxy_set_header CF-Connecting-IP "";');
	});
});

describe('headers of the site', () => {
	it('allow the theme script of the page and no other inline script', () => {
		const hashes = [...page.querySelectorAll('script:not([src])')].map(
			({ textContent }) =>
				`'sha256-${createHash('sha256')
					.update(textContent ?? '')
					.digest('base64')}'`,
		);
		const policy = headers.find(({ key }) => key === 'Content-Security-Policy')?.value;
		expect(policy).toContain(`script-src 'self' ${hashes.join(' ')};`);
		expect(policy).not.toContain('unsafe');
	});

	it('the forms do not build code from text, which the policy forbids', () => {
		expect(z.config().jitless).toBe(true);
	});

	it.each([
		['/', true],
		['/accommodations/1', true],
		['/assets/index.js', true],
		['/apiary', true],
		// The API sends its own
		['/api/users', false],
	])('Vercel adds them to %s: %s', (path, expected) => {
		expect(new RegExp(`^${source}$`).test(path)).toBe(expected);
	});

	it('are the same in nginx, at each address except the API', () => {
		const lines = readFileSync('nginx.headers.conf', 'utf8').matchAll(
			/^add_header (\S+) "(.*)" always;$/gm,
		);
		expect([...lines].map(([, key, value]) => ({ key, value }))).toEqual(headers);

		const locations = [...nginx.matchAll(/location (?:= )?(\S+) \{([^}]*)\}/g)];
		const without = locations.filter(
			([, , body]) => !body.includes('include /etc/nginx/headers.conf;'),
		);
		expect(without.map(([, path]) => path)).toEqual(['/api/']);
	});
});
