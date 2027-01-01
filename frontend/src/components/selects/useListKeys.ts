import { type KeyboardEvent, type RefObject, useEffect } from 'react';

type Options = {
	isOpen: boolean;
	listRef: RefObject<HTMLDivElement | null>;
	/** Closes the list and gives the keyboard back to its button. */
	close: () => void;
	choose: (index: number) => void;
};

/** The keyboard in an open list, as in a select of the browser. */
export const useListKeys = ({ isOpen, listRef, close, choose }: Options) => {
	useEffect(() => {
		if (!isOpen) return;
		listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
	}, [isOpen, listRef]);

	return (e: KeyboardEvent<HTMLDivElement>) => {
		const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'));
		const now = items.indexOf(document.activeElement as HTMLElement);
		const last = items.length - 1;
		// A press on the edge of the list leaves the focus on the list itself
		const chooseNow = () => now >= 0 && choose(now);
		const steps: Record<string, () => void> = {
			ArrowDown: () => items[Math.min(now + 1, last)].focus(),
			ArrowUp: () => items[Math.max(now - 1, 0)].focus(),
			Home: () => items[0].focus(),
			End: () => items[last].focus(),
			Enter: chooseNow,
			' ': chooseNow,
			Escape: close,
		};
		// From the button the browser itself goes on to the next field
		if (e.key === 'Tab') close();
		if (!steps[e.key]) return;
		// Otherwise the page scrolls, or the form is sent
		e.preventDefault();
		steps[e.key]();
	};
};
