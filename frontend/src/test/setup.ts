import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// A page that loads on demand can need more than the default second on a busy computer.
// Keep it well below testTimeout in vitest.config.ts, so a failure says what was not found.
configure({ asyncUtilTimeout: 4000 });

// jsdom does not lay a page out, so it has nothing to scroll
Element.prototype.scrollIntoView ??= () => {};

// Testing Library cleans the page up by itself only when Vitest globals are on.
afterEach(cleanup);
