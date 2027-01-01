import { afterEach, expect, it, vi } from 'vitest';
import i18n from '.';

afterEach(async () => {
	await i18n.changeLanguage('en');
	localStorage.clear();
});

it('the page says in which language it is', async () => {
	expect(document.documentElement.lang).toBe('en');
	await i18n.changeLanguage('uk');
	expect(document.documentElement.lang).toBe('uk');
	// The site has no German texts and shows the English ones
	await i18n.changeLanguage('de');
	expect(document.documentElement.lang).toBe('en');
});

it('the saved language is named from the start', async () => {
	localStorage.setItem('language', 'uk');
	vi.resetModules();
	await import('.');
	expect(document.documentElement.lang).toBe('uk');
});
