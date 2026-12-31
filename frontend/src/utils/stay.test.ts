import { expect, it } from 'vitest';
import { guestsFrom } from './stay';

it.each([
	[null, 1],
	['', 1],
	['0', 1],
	['1', 1],
	['3', 3],
	['4', 4],
	['5', 4],
	['9'.repeat(400), 4],
	['-2', 1],
	['2.5', 1],
	['1e1', 1],
	['abc', 1],
])('guests=%s for a listing that takes 4: %i', (value, expected) => {
	expect(guestsFrom(value, 4)).toBe(expected);
});
