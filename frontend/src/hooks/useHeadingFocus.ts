import { type RefObject, useCallback, useRef } from 'react';

/** For the pager of a list: the heading needs `ref={headingRef}` and `tabIndex={-1}`. */
export const useHeadingFocus = (): {
	headingRef: RefObject<HTMLHeadingElement | null>;
	goToHeading: () => void;
} => {
	const headingRef = useRef<HTMLHeadingElement>(null);
	const goToHeading = useCallback(() => {
		// The buttons are at the bottom: without this the visitor stays at the end of the new page
		headingRef.current?.scrollIntoView();
		// The pressed button is off while the page is loading and would lose the keyboard
		headingRef.current?.focus({ preventScroll: true });
	}, []);
	return { headingRef, goToHeading };
};
