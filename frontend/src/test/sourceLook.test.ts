import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
	.filter((path) => /\.(ts|tsx|scss)$/.test(path) && !/\.test\.tsx?$/.test(path))
	.map((path) => ({ path, text: readFileSync(`src/${path}`, 'utf8') }));

// © is ordinary text, although Unicode counts it as a picture.
const PICTURE = /(?!©)\p{Extended_Pictographic}/u;
const COLOUR = /#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b|\b(?:rgb|hsl)a?\(/i;

const LAST_CODE_POINT = 0x10ffff;

/** `&#10006;`, `\2714` and `\u2714` are pictures too. */
const decodeCodes = (text: string) =>
	text
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/(?:&#x|\\u?\{?)([\da-f]{4,6})\b[;}]?/gi, (whole, code) => {
			const point = Number.parseInt(code, 16);
			return point > LAST_CODE_POINT ? whole : String.fromCodePoint(point);
		});

const linesWith = (pattern: RegExp, chosen: typeof files) =>
	chosen.flatMap(({ path, text }) =>
		decodeCodes(text)
			.split('\n')
			.flatMap((line, i) => (pattern.test(line) ? [`${path}:${i + 1} ${line.trim()}`] : [])),
	);

describe('source files', () => {
	it('are found', () => {
		expect(files.length).toBeGreaterThan(100);
	});

	it.each(['✔', '&#10006;', '&#x2716;', "'\\2714'", "'\\u2714'", "'\\u{1f4b3}'"])(
		'a picture written as %s is noticed',
		(text) => {
			expect(linesWith(PICTURE, [{ path: 'x', text }])).toHaveLength(1);
		},
	);

	it('use icons, not emoji', () => {
		expect(linesWith(PICTURE, files)).toEqual([]);
	});

	it('keep colours in the theme file, not in components', () => {
		const code = files.filter(({ path }) => !path.endsWith('.scss'));
		expect(linesWith(COLOUR, code)).toEqual([]);
	});
});
