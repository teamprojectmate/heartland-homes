import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// A page that loads on demand can need more than the default second on a busy computer.
// Keep it well below testTimeout in vitest.config.ts, so a failure says what was not found.
configure({ asyncUtilTimeout: 4000 });

// jsdom does not lay a page out, so it has nothing to scroll and no size to watch
Element.prototype.scrollIntoView ??= () => {};
globalThis.ResizeObserver ??= class {
	observe() {}
	unobserve() {}
	disconnect() {}
};

// jsdom knows <dialog>, but cannot open it as a window. As in a browser, «close» comes a little later
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
	this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
	if (!this.open) return;
	this.open = false;
	queueMicrotask(() => this.dispatchEvent(new Event('close')));
};

// Testing Library cleans the page up by itself only when Vitest globals are on.
afterEach(cleanup);
