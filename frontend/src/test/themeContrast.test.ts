import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const MIN_TEXT = 4.5;
const MIN_EDGE = 3;

const source = readFileSync('src/styles/abstract/_theme.scss', 'utf8');

type Tokens = Map<string, string>;

const readBlock = (selector: string): Tokens => {
	const start = source.indexOf(`${selector} {`);
	if (start === -1) throw new Error(`No block ${selector}`);
	const block = source.slice(start, source.indexOf('\n}', start));
	return new Map(
		[...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]),
	);
};

const light = readBlock(':root');
const dark: Tokens = new Map([...light, ...readBlock("[data-theme='dark']")]);

const toHex = (tokens: Tokens, name: string): string => {
	const value = tokens.get(name);
	if (!value) throw new Error(`No token ${name}`);
	const alias = /^var\((--[\w-]+)\)$/.exec(value);
	if (alias) return toHex(tokens, alias[1]);
	const short = /^#([\da-f])([\da-f])([\da-f])$/i.exec(value);
	return short
		? `#${short
				.slice(1)
				.map((digit) => digit + digit)
				.join('')}`
		: value;
};

const luminance = (hex: string): number => {
	if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error(`Not a solid colour: ${hex}`);
	const [red, green, blue] = [1, 3, 5].map((at) => {
		const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
		return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

const contrast = (tokens: Tokens, front: string, back: string): number => {
	const [low, high] = [front, back]
		.map((name) => luminance(toHex(tokens, name)))
		.sort((first, second) => first - second);
	return (high + 0.05) / (low + 0.05);
};

const pairs = (fronts: string[], backs: string[]) =>
	fronts.flatMap((front) => backs.map((back) => [front, back] as const));

const PAGE_BACKGROUNDS = ['--bg-primary', '--bg-surface', '--bg-surface-hover', '--bg-input'];
const TONES = ['info', 'success', 'warning', 'danger', 'neutral'];
const TONE_BACKGROUNDS = TONES.map((tone) => `--tone-${tone}-bg`);

const TEXT_PAIRS = [
	...pairs(
		['--text-primary', '--text-secondary', '--text-muted', '--text-heading', '--color-primary'],
		PAGE_BACKGROUNDS,
	),
	...pairs(['--text-on-primary'], ['--color-primary', '--color-primary-hover']),
	...pairs(['--text-on-danger'], ['--danger-solid', '--danger-solid-hover']),
	...TONES.map((tone) => [`--tone-${tone}-text`, `--tone-${tone}-bg`] as const),
	// Buttons under the mouse
	...pairs(['--text-primary', '--color-primary'], ['--border-color']),
	...pairs(['--tone-success-text', '--tone-warning-text'], ['--bg-surface-hover']),
	['--dark-panel-bg', '--dark-panel-accent'] as const,
	['--dark-panel-bg', '--dark-panel-text'] as const,
	// A payment card is painted with a tone and holds ordinary text
	...pairs(['--text-primary', '--color-primary'], TONE_BACKGROUNDS),
	...pairs(['--banner-heading', '--banner-text'], ['--banner-bg']),
	...pairs(
		['--dark-panel-text', '--dark-panel-muted', '--dark-panel-accent'],
		['--dark-panel-bg', '--dark-panel-hover'],
	),
];

const EDGE_PAIRS = [
	...pairs(['--field-border'], PAGE_BACKGROUNDS),
	// The icon of the error screen
	...pairs(['--danger-solid'], PAGE_BACKGROUNDS),
	...pairs(['--focus-on-page'], [...PAGE_BACKGROUNDS, ...TONE_BACKGROUNDS]),
	...pairs(['--focus-on-dark'], ['--banner-bg', '--dark-panel-bg', '--dark-panel-hover']),
];

describe.each([
	['light', light],
	['dark', dark],
] as const)('colours of the %s theme', (_name, tokens) => {
	it.each(TEXT_PAIRS)('%s is readable on %s', (front, back) => {
		expect(contrast(tokens, front, back)).toBeGreaterThanOrEqual(MIN_TEXT);
	});

	it.each(EDGE_PAIRS)('%s is visible on %s', (front, back) => {
		expect(contrast(tokens, front, back)).toBeGreaterThanOrEqual(MIN_EDGE);
	});
});
