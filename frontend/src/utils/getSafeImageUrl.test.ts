import { describe, expect, it } from 'vitest';
import { getSafeImageUrl, NO_IMAGE } from './getSafeImageUrl';

describe('getSafeImageUrl', () => {
	it.each(['', null, undefined])(
		'gives the placeholder when there is no address: %s',
		(address) => {
			expect(getSafeImageUrl(address)).toBe(NO_IMAGE);
		},
	);

	it.each([
		['https://www.dropbox.com/s/a/photo.jpg', 'https://www.dropbox.com/s/a/photo.jpg?raw=1'],
		['https://dropbox.com/s/a/photo.jpg?dl=0', 'https://dropbox.com/s/a/photo.jpg?raw=1'],
		[
			'https://www.dropbox.com/scl/fi/a/photo.jpg?rlkey=key&dl=0',
			'https://www.dropbox.com/scl/fi/a/photo.jpg?rlkey=key&raw=1',
		],
		[
			'https://www.dropbox.com/scl/fi/a/photo.jpg?rlkey=key&dl=1',
			'https://www.dropbox.com/scl/fi/a/photo.jpg?rlkey=key&raw=1',
		],
		['https://www.dropbox.com/s/a/photo.jpg?raw=1', 'https://www.dropbox.com/s/a/photo.jpg?raw=1'],
	])('asks Dropbox for the file itself: %s', (address, expected) => {
		expect(getSafeImageUrl(address)).toBe(expected);
	});

	it.each([
		'https://example.com/photo.jpg',
		'https://example.com/photo.jpg?dl=0',
		'https://www.dropbox.com.evil.example/photo.jpg?dl=0',
		'https://notdropbox.com/photo.jpg',
		'https://example.com/www.dropbox.com/photo.jpg',
		'https://www.dropbox.com@evil.example/photo.jpg',
		'/assets/photo.jpg',
		'not an address',
	])('leaves every other address as it is: %s', (address) => {
		expect(getSafeImageUrl(address)).toBe(address);
	});
});
